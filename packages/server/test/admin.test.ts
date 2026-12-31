import { env } from 'cloudflare:workers'
import { createScheduledController, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { exportJWK, generateKeyPair, createLocalJWKSet, SignJWT } from 'jose'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import worker from '../src/index'
import { adminFromGoogle } from '../src/admin'
import { esquecerCatalogo } from '../src/catalogo'
import { createSession } from '../src/auth'
import { call, connect, cookieOf, login, openSocket, ORIGIN, TestSocket } from './helpers'

const ADMIN = 'chefe@teste.local'
const temas = Array.from({ length: 8 }, (_, i) => `Tema de cozinha ${i}`)
const nova = { id: null, nome: 'Cozinha da Vó', resumo: 'Panela e pitaco', texto: 'Uma sala sobre cozinha.', temas, ativa: true, versao: 0 }

beforeEach(esquecerCatalogo)

async function entrar(email = ADMIN) {
  const res = await call('POST', '/api/admin/entrar', { body: { dev: email } })
  return { res, headers: { cookie: res.ok ? cookieOf(res) : '' } }
}
const painel = async (headers: HeadersInit) => (await call('GET', '/api/admin/painel', { headers })).json<any>()

describe('quem entra', () => {
  test('só e-mail da lista, e o cookie fica restrito à administração', async () => {
    expect((await entrar('outro@teste.local')).res.status).toBe(403)
    const cookie = (await entrar()).res.headers.get('set-cookie')!
    for (const a of ['HttpOnly', 'SameSite=Strict', 'Path=/api/admin', 'Secure']) expect(cookie).toContain(a)
  })

  test('sem DEV_LOGIN o atalho de desenvolvimento não existe', async () => {
    for (const DEV_LOGIN of [undefined, '0']) {
      expect((await call('POST', '/api/admin/entrar', { body: { dev: ADMIN }, env: { ...env, DEV_LOGIN } })).status).toBe(400)
    }
  })

  test('Google: exige lista, e-mail confirmado e o nosso cliente', async () => {
    const keys = await generateKeyPair('RS256')
    const getKey = createLocalJWKSet({ keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'k', alg: 'RS256' }] })
    const token = (claims: Record<string, unknown>, aud = 'cliente-admin') =>
      new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setSubject('1').setIssuer('https://accounts.google.com')
        .setAudience(aud).setIssuedAt().setExpirationTime('1h').sign(keys.privateKey)
    const e = { ...env, ADMIN_GOOGLE_CLIENT_ID: 'cliente-admin' }
    expect(await adminFromGoogle(await token({ email: 'Chefe@Teste.local', email_verified: true }), e, getKey)).toBe(ADMIN)
    expect(await adminFromGoogle(await token({ email: ADMIN, email_verified: false }), e, getKey)).toBeNull()
    expect(await adminFromGoogle(await token({ email: ADMIN }), e, getKey)).toBeNull()
    expect(await adminFromGoogle(await token({ email: 'x@teste.local', email_verified: true }), e, getKey)).toBeNull()
    expect(await adminFromGoogle(await token({ email: ADMIN, email_verified: true }, 'outro'), e, getKey)).toBeNull()
    expect(await adminFromGoogle(await token({ email: ADMIN, email_verified: true }), { ...e, ADMIN_EMAILS: undefined }, getKey)).toBeNull()
  })

  test('toda rota recusa quem não é administrador', async () => {
    const jogador = await login('curioso')
    const comoAdmin = `admin=${await createSession(ADMIN, env.SESSION_SECRET!)}`
    const { headers } = await entrar()
    const rotas = [['GET', 'painel'], ['POST', 'denuncias'], ['POST', 'frases'], ['POST', 'desbloquear'], ['PUT', 'salas']] as const
    for (const [method, path] of rotas) {
      for (const cookie of ['', jogador.cookie, jogador.cookie.replace('sessao', 'admin'), comoAdmin]) {
        expect((await call(method, `/api/admin/${path}`, { headers: { cookie }, body: method === 'GET' ? undefined : {} })).status, `${path} ${cookie}`).toBe(401)
      }
      // Saiu da lista: o cookie que ainda vale deixa de servir.
      expect((await call(method, `/api/admin/${path}`, { headers, env: { ...env, ADMIN_EMAILS: 'outro@teste.local' }, body: method === 'GET' ? undefined : {} })).status).toBe(401)
    }
  })

  test('o cookie de administrador não vira sessão de jogador', async () => {
    const { headers } = await entrar()
    expect((await call('GET', '/api/eu', { headers: { cookie: headers.cookie.replace('admin', 'sessao') } })).status).toBe(401)
  })
})

describe('denúncia e bloqueio', () => {
  // Gente nova a cada teste: a sala continua viva entre eles, e o freio de denúncias também.
  let vez = 0
  async function denunciar(motivo = 'ofensa') {
    vez++
    const a = await login(`ana${vez}`)
    const b = await login(`bia${vez}`)
    const sa = await connect(a.cookie)
    const sb = await connect(b.cookie)
    sb.send({ tipo: 'conversar', texto: 'coisa feia' })
    await sa.next('conversa')
    sa.send({ tipo: 'denunciar', jogadorId: b.userId, motivo: motivo as 'ofensa' })
    return { a, b, sa, sb, apelido: `bia${vez}` }
  }

  test('chega ao painel com a conversa, uma vez só', async () => {
    const { a, b, sa, apelido } = await denunciar()
    await sa.next('denuncia_recebida')
    sa.send({ tipo: 'denunciar', jogadorId: b.userId, motivo: 'spam' })
    await sa.next('denuncia_recebida')
    const { headers } = await entrar()
    const { denuncias } = await painel(headers)
    const minhas = denuncias.filter((d: any) => d.denunciadoId === b.userId)
    expect(minhas).toHaveLength(1)
    expect(minhas[0]).toMatchObject({ apelido, motivo: 'ofensa', sala: 'geral', conversa: expect.arrayContaining([expect.objectContaining({ apelido, texto: 'coisa feia', autorId: b.userId })]) })
    expect(JSON.stringify(minhas[0])).not.toContain(a.userId)
  })

  test('leva as frases da pessoa, até as da rodada que acabou de passar', async () => {
    const a = await login('leitora')
    const b = await login('autora')
    const sa = await connect(a.cookie)
    await connect(b.cookie)
    const [nome] = await env.LOBBY.get(env.LOBBY.idFromName('pt-BR')).roomsOf(b.userId)
    await runInDurableObject(env.ROOM.get(env.ROOM.idFromName(nome!)), (instance) => {
      const { state } = (instance as any).saved
      state.phrases = [{ id: 'p2', authorId: b.userId, text: 'frase de agora', at: 1 }]
      state.previousPhrases = [{ id: 'p1', authorId: b.userId, text: 'frase feia', at: 1 }, { id: 'p0', authorId: a.userId, text: 'frase minha', at: 1 }]
    })
    sa.send({ tipo: 'denunciar', jogadorId: b.userId, motivo: 'ofensa' })
    await sa.next('denuncia_recebida')
    const { headers } = await entrar()
    const { conversa } = (await painel(headers)).denuncias.find((d: any) => d.denunciadoId === b.userId)
    const textos = conversa.map((m: any) => m.texto)
    expect(textos).toEqual(expect.arrayContaining(['Frase na partida: frase feia', 'Frase na partida: frase de agora']))
    expect(textos).not.toContain('Frase na partida: frase minha')
  })

  test('não dá para denunciar a si mesmo, robô ou quem não está na sala', async () => {
    const a = await login('ana')
    const s = await connect(a.cookie)
    const { estado } = await s.next('estado')
    const robo = estado.jogadores.find((j) => j.robo)!
    for (const jogadorId of [a.userId, robo.id, 'ninguem']) {
      s.send({ tipo: 'denunciar', jogadorId, motivo: 'ofensa' })
      expect((await s.next('erro')).codigo).toBe('denuncia_invalida')
    }
  })

  test('bloquear tira da partida, impede voltar e resolve as denúncias da pessoa', async () => {
    const { b, sa, sb, apelido } = await denunciar()
    await sa.next('denuncia_recebida')
    const { headers } = await entrar()
    const { id } = (await painel(headers)).denuncias.find((d: any) => d.denunciadoId === b.userId)
    expect((await call('POST', '/api/admin/denuncias', { headers, body: { id, acao: 'bloquear' } })).status).toBe(204)
    expect(await sb.closed).toBe(4003)
    expect((await openSocket({ cookie: b.cookie })).status).toBe(403)
    expect(await (await call('GET', '/api/eu', { headers: { cookie: b.cookie } })).json()).toMatchObject({ bloqueado: true })
    const depois = await painel(headers)
    expect(depois.denuncias.some((d: any) => d.denunciadoId === b.userId)).toBe(false)
    expect(depois.bloqueios).toContainEqual(expect.objectContaining({ usuarioId: b.userId, apelido }))

    expect((await call('POST', '/api/admin/desbloquear', { headers, body: { usuarioId: b.userId } })).status).toBe(204)
    expect((await openSocket({ cookie: b.cookie })).status).toBe(101)
  })

  describe('ninguém bloqueado escapa', () => {
    const gravar = (id: string) =>
      env.DB.prepare("INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) VALUES (?, 'X', 1, 'teste')").bind(id).run()
    const salaDe = async (id: string) => {
      const [nome] = await env.LOBBY.get(env.LOBBY.idFromName('pt-BR')).roomsOf(id)
      return env.ROOM.get(env.ROOM.idFromName(nome!))
    }

    test('bloqueio gravado depois da primeira conferência, no meio da entrada', async () => {
      const { userId } = await login('apressado')
      await gravar(userId)
      const nome = await env.LOBBY.get(env.LOBBY.idFromName('pt-BR')).assign(userId)
      const headers = { upgrade: 'websocket', 'x-sala': nome, 'x-usuario': userId, 'x-apelido': 'apressado' }
      const res = await env.ROOM.get(env.ROOM.idFromName(nome)).fetch('https://sala/', { headers })
      expect(await new TestSocket(res.webSocket!).closed).toBe(4003)
    })

    test('mensagem de conexão já encerrada é ignorada', async () => {
      const a = await login('ouvinte')
      const b = await login('teimoso')
      const sa = await connect(a.cookie)
      await connect(b.cookie)
      const sala = await salaDe(b.userId)
      await runInDurableObject(sala, async (room, ctx) => {
        const ws = ctx.getWebSockets(b.userId)[0]!
        await room.block(b.userId)
        await room.webSocketMessage(ws, JSON.stringify({ tipo: 'conversar', texto: 'ainda estou aqui' }))
      })
      sa.send({ tipo: 'conversar', texto: 'silêncio' })
      const vistas: string[] = []
      while (!vistas.includes('silêncio')) vistas.push(...(await sa.next('conversa')).mensagens.map((m) => m.texto))
      expect(vistas).not.toContain('ainda estou aqui')
    })

    test('se a retirada falhou, a próxima troca de fase tira', async () => {
      const { cookie, userId } = await login('sobrevivente')
      const s = await connect(cookie)
      await gravar(userId)
      await runDurableObjectAlarm(await salaDe(userId))
      expect(await s.closed).toBe(4003)
    })

    test('falha ao retirar não vira erro para o administrador', async () => {
      const { b, sa } = await denunciar()
      await sa.next('denuncia_recebida')
      const { headers } = await entrar()
      const { id } = (await painel(headers)).denuncias.find((d: any) => d.denunciadoId === b.userId)
      const quebrado = { ...env, LOBBY: { idFromName: () => { throw new Error('fora') } } as unknown as Env['LOBBY'] }
      vi.spyOn(console, 'error').mockImplementation(() => {})
      expect((await call('POST', '/api/admin/denuncias', { headers, env: quebrado, body: { id, acao: 'bloquear' } })).status).toBe(204)
      vi.restoreAllMocks()
      expect((await openSocket({ cookie: b.cookie })).status).toBe(403)
    })
  })

  test('arquivar só tira da lista', async () => {
    const { b, sa } = await denunciar()
    await sa.next('denuncia_recebida')
    const { headers } = await entrar()
    const { id } = (await painel(headers)).denuncias.find((d: any) => d.denunciadoId === b.userId)
    expect((await call('POST', '/api/admin/denuncias', { headers, body: { id, acao: 'arquivar' } })).status).toBe(204)
    expect((await painel(headers)).denuncias.some((d: any) => d.id === id)).toBe(false)
    expect((await openSocket({ cookie: b.cookie })).status).toBe(101)
    expect((await call('POST', '/api/admin/denuncias', { headers, body: { id, acao: 'explodir' } })).status).toBe(400)
    expect((await call('POST', '/api/admin/denuncias', { headers, body: { id: 'nada', acao: 'bloquear' } })).status).toBe(404)
  })

  test('denúncias somem depois de 90 dias', async () => {
    const dia = 24 * 60 * 60 * 1000
    const inserir = (id: string, em: number) => env.DB.prepare(
      "INSERT INTO denuncias (id, criada_em, sala, denunciante_id, denunciado_id, denunciado_apelido, motivo, conversa) VALUES (?, ?, 'geral', ?, 'y', 'Y', 'spam', '[]')").bind(id, em, id).run()
    await inserir('velha', Date.now() - 91 * dia)
    await inserir('recente', Date.now() - 89 * dia)
    await worker.scheduled(createScheduledController(), env)
    const { results } = await env.DB.prepare("SELECT id FROM denuncias WHERE id IN ('velha', 'recente')").all()
    expect(results).toEqual([{ id: 'recente' }])
  })
})

describe('salas e temas', () => {
  const salvar = (headers: HeadersInit, body: unknown) => call('PUT', '/api/admin/salas', { headers, body })

  test('sala nova aparece no jogo, no site e no sorteio', async () => {
    const { headers } = await entrar()
    const res = await salvar(headers, nova)
    expect([res.status, await res.json()]).toMatchObject([200, { id: 'cozinha-da-vo', versao: 1 }])
    const salas = await (await call('GET', '/api/salas')).json<{ id: string }[]>()
    expect(salas.map((s) => s.id)).toContain('cozinha-da-vo')
    const pagina = await call('GET', '/salas/cozinha-da-vo')
    expect(pagina.status).toBe(200)
    expect(await pagina.text()).toContain('Tema de cozinha 0')
    expect(await (await call('GET', '/sitemap.xml')).text()).toContain('/salas/cozinha-da-vo<')
    const { estado } = await (await connect((await login('cida')).cookie, 'cozinha-da-vo')).next('estado')
    expect(estado).toMatchObject({ universo: 'Cozinha da Vó', tema: expect.stringMatching(/^Tema de cozinha \d$/) })
  })

  test('editar, desligar tema com # e desligar a sala', async () => {
    const { headers } = await entrar()
    const { id, versao } = await (await salvar(headers, { ...nova, nome: 'Praia' })).json<any>()
    await salvar(headers, { ...nova, id, nome: 'Praia', temas: [...temas, '# Tema guardado'], versao })
    const html = await (await call('GET', `/salas/${id}`)).text()
    expect(html).not.toContain('Tema guardado')
    expect((await painel(headers)).salas.find((s: any) => s.id === id).temas).toContain('# Tema guardado')
    expect((await salvar(headers, { ...nova, id, nome: 'Praia', ativa: false, versao: 2 })).status).toBe(200)
    expect((await call('GET', `/salas/${id}`)).status).toBe(404)
    expect((await painel(headers)).salas.find((s: any) => s.id === id).ativa).toBe(false)
  })

  test('sala que já vem com o jogo também pode ser mudada', async () => {
    const { headers } = await entrar()
    const sala = (await painel(headers)).salas.find((s: any) => s.id === 'futebol')
    expect((await salvar(headers, { ...sala, temas: temas.map((t) => t.replace('cozinha', 'bola')) })).status).toBe(200)
    expect(await (await call('GET', '/salas/futebol')).text()).toContain('Tema de bola 0')
  })

  test('dois administradores ao mesmo tempo: o segundo é avisado', async () => {
    const { headers } = await entrar()
    const sala = (await painel(headers)).salas.find((s: any) => s.id === 'tecnologia')
    expect((await salvar(headers, sala)).status).toBe(200)
    expect((await salvar(headers, sala)).status).toBe(409)
  })

  test('recusa sala mal preenchida, com o motivo', async () => {
    const { headers } = await entrar()
    const ruins: [Record<string, unknown>, RegExp][] = [
      [{ nome: 'ab' }, /nome/i], [{ nome: 'Geral' }, /já existe/i], [{ nome: '!!!' }, /nome/i], [{ temas: temas.slice(0, 5) }, /6 temas/],
      [{ temas: [...temas, 'x'.repeat(81)] }, /tema/i], [{ temas: [...temas, 'que porra é essa'] }, /palavra/i], [{ temas: 'x' }, /./],
      [{ resumo: '' }, /resumo/i], [{ texto: 'x'.repeat(401) }, /texto/i], [{ id: 'nao-existe' }, /existe/i],
    ]
    for (const [mudanca, motivo] of ruins) {
      const res = await salvar(headers, { ...nova, nome: 'Sala Ruim', ...mudanca })
      expect(res.status, JSON.stringify(mudanca)).toBe(400)
      expect((await res.json<any>()).motivo).toMatch(motivo)
    }
    const geral = (await painel(headers)).salas.find((s: any) => s.id === 'geral')
    const res = await salvar(headers, { ...geral, ativa: false })
    expect([res.status, (await res.json<any>()).motivo]).toEqual([400, expect.stringMatching(/não pode ser desligada/)])
  })

  test('toda sala que vem com o jogo pode ser salva como está', async () => {
    const { headers } = await entrar()
    const { salas } = await painel(headers)
    expect(salas.length).toBeGreaterThanOrEqual(8)
    for (const sala of salas) {
      const res = await salvar(headers, sala)
      expect([sala.id, res.status, await res.json()]).toMatchObject([sala.id, 200, {}])
    }
  })

  test('banco fora do ar não derruba o site', async () => {
    const quebrado = { ...env, DB: { prepare: () => { throw new Error('fora') } } as unknown as D1Database }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await call('GET', '/salas/odontologia', { env: quebrado })).status).toBe(200)
    vi.restoreAllMocks()
  })
})

test('a página de administração é servida e escrita de outro site é recusada', async () => {
  expect((await env.ASSETS.fetch(`${ORIGIN}/admin`)).status).toBe(200)
  const { headers } = await entrar()
  expect((await call('PUT', '/api/admin/salas', { headers: { ...headers, origin: 'https://mal.example' }, body: nova })).status).toBe(403)
})

test('o painel mostra o movimento dos últimos dias, do mais novo para o mais antigo', async () => {
  const { headers } = await entrar()
  await env.DB.exec("INSERT INTO contagem VALUES ('2026-12-30', 5, 2, 1), ('2026-12-31', 9, 4, 3)")
  expect((await painel(headers)).movimento.slice(0, 2)).toEqual([
    { dia: '2026-12-31', partidas: 9, acompanhadas: 4, entreAmigos: 3 },
    { dia: '2026-12-30', partidas: 5, acompanhadas: 2, entreAmigos: 1 },
  ])
})
