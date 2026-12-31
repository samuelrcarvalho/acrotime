import { env } from 'cloudflare:workers'
import { createScheduledController, runDurableObjectAlarm } from 'cloudflare:test'
import { describe, expect, test } from 'vitest'
import worker from '../src/index'
import { createSession } from '../src/auth'
import { call, connect, cookieOf, login, TestSocket } from './helpers'

const entrar = (body: object) => call('POST', '/auth/anonimo', { body: { ...body, termos: true } })
/** O login de desenvolvimento passa pelo mesmo caminho da conta Google. */
const google = (nome: string, cookie = '') => call('POST', '/auth/dev', { body: { nome }, headers: { cookie } })
const conta = async (cookie: string) => (await call('GET', '/api/conta', { headers: { cookie } })).json<any>()
const eu = (cookie: string) => call('GET', '/api/eu', { headers: { cookie } })
const apagar = (cookie: string) => call('DELETE', '/api/conta', { headers: { cookie } })
const bloquear = (id: string) =>
  env.DB.prepare("INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) VALUES (?, 'X', 1, 'teste')").bind(id).run()
const linhas = async (tabela: string, coluna: string, id: string) =>
  (await env.DB.prepare(`SELECT * FROM ${tabela} WHERE ${coluna} = ?`).bind(id).all()).results

describe('nome e e-mail', () => {
  test('guarda o e-mail e só a própria pessoa o vê', async () => {
    const res = await entrar({ apelido: 'Rita', email: ' Rita@Exemplo.com ' })
    expect(res.status).toBe(200)
    expect(JSON.stringify(await res.json())).not.toContain('xemplo')
    expect(await conta(cookieOf(res))).toEqual({ apelido: 'Rita', tipo: 'email', email: 'rita@exemplo.com' })
  })

  test('sem e-mail, ou com ele em branco, continua valendo só o nome', async () => {
    for (const body of [{ apelido: 'Rita' }, { apelido: 'Rita', email: '  ' }]) {
      expect(await conta(cookieOf(await entrar(body)))).toEqual({ apelido: 'Rita', tipo: 'nome', email: null })
    }
  })

  test('e-mail malfeito é recusado sem criar sessão', async () => {
    for (const email of ['rita', 'rita@', '@x.com', 'rita@x', 'ri ta@x.com', 'a@b@c.com', `${'a'.repeat(250)}@x.com`, 5]) {
      const res = await entrar({ apelido: 'Rita', email })
      expect([res.status, await res.json()], String(email)).toEqual([400, { motivo: 'email' }])
      expect(res.headers.get('set-cookie')).toBeNull()
    }
  })

  test('repetir o e-mail de alguém não abre a conta dessa pessoa nem revela que existe', async () => {
    const [a, b] = [await entrar({ apelido: 'Dona', email: 'dona@x.com' }), await entrar({ apelido: 'Outra', email: 'dona@x.com' })]
    expect([a.status, b.status]).toEqual([200, 200])
    const [ja, jb] = [await a.json<any>(), await b.json<any>()]
    expect(Object.keys(ja)).toEqual(Object.keys(jb))
    expect(ja.id).not.toBe(jb.id)
    expect((await conta(cookieOf(a))).apelido).toBe('Dona')
  })
})

describe('conta Google', () => {
  test('quem jogava só com o nome liga a conta e continua a mesma pessoa', async () => {
    const res = await entrar({ apelido: 'Lia' })
    const { id } = await res.json<any>()
    const ligada = await google('g-lia', cookieOf(res))
    expect(await ligada.json()).toEqual({ id, apelido: 'Lia' })
    expect((await conta(cookieOf(ligada))).tipo).toBe('google')
    expect(await (await google('g-lia')).json()).toEqual({ id, apelido: 'Lia' })
  })

  test('conta que já existe volta com o nome dela, e o acesso só com nome é apagado', async () => {
    const primeira = await google('g-velha', cookieOf(await entrar({ apelido: 'Antiga' })))
    const { id } = await primeira.json<any>()
    const visita = await entrar({ apelido: 'Nova', email: 'nova@x.com' })
    const { id: visitaId } = await visita.json<any>()
    expect(await (await google('g-velha', cookieOf(visita))).json()).toEqual({ id, apelido: 'Antiga' })
    expect(await linhas('usuarios', 'id', visitaId)).toEqual([])
    expect(await linhas('cadastros', 'usuario_id', visitaId)).toEqual([])
  })

  test('entrar com outra conta Google não mexe na primeira', async () => {
    const a = await google('g-um')
    const b = await google('g-dois', cookieOf(a))
    expect((await a.json<any>()).id).not.toBe((await b.json<any>()).id)
    expect((await eu(cookieOf(a))).status).toBe(200)
  })

  test('bloqueio acompanha quem liga uma conta, nova ou já existente', async () => {
    const { id: velhaId } = await (await google('g-existente')).json<any>()
    for (const nome of ['g-inedita', 'g-existente']) {
      const res = await entrar({ apelido: 'Chato' })
      await bloquear((await res.json<any>()).id)
      expect(await (await google(nome, cookieOf(res))).json()).toMatchObject({ bloqueado: true })
      expect(await (await google(nome)).json()).toMatchObject({ bloqueado: true })
    }
    expect(await linhas('bloqueios', 'usuario_id', velhaId)).toHaveLength(1)
  })
})

test('denúncia contra quem jogava sem conta acompanha a conta Google', async () => {
  const { id: contaId } = await (await google('g-denunciada')).json<any>()
  const res = await entrar({ apelido: 'Alvo' })
  const { id } = await res.json<any>()
  await env.DB.prepare("INSERT INTO denuncias (id, criada_em, sala, denunciante_id, denunciado_id, denunciado_apelido, motivo, conversa) VALUES ('segue', 1, 'geral', 'z', ?, 'Alvo', 'spam', ?)")
    .bind(id, JSON.stringify([{ autorId: id, texto: 'oi' }])).run()
  await google('g-denunciada', cookieOf(res))
  expect(await linhas('denuncias', 'id', 'segue')).toMatchObject([{ denunciado_id: contaId, conversa: expect.stringContaining(contaId) }])
})

describe('apagar a conta', () => {
  test('some com o nome e o e-mail e encerra a sessão', async () => {
    const res = await entrar({ apelido: 'Sumiu', email: 'sumiu@x.com' })
    const { id } = await res.json<any>()
    const fim = await apagar(cookieOf(res))
    expect(fim.status).toBe(204)
    expect(fim.headers.get('set-cookie')).toMatch(/^sessao=;.*Max-Age=0/)
    expect(await linhas('usuarios', 'id', id)).toEqual([])
    expect(await linhas('cadastros', 'usuario_id', id)).toEqual([])
    expect((await eu(cookieOf(res))).status).toBe(401)
  })

  test('conta Google bloqueada ou denunciada perde o nome, mas não o vínculo', async () => {
    for (const caso of ['bloqueio', 'denuncia']) {
      const res = await google(`g-${caso}`, cookieOf(await entrar({ apelido: 'Fugiu', email: 'fugiu@x.com' })))
      const { id } = await res.json<any>()
      if (caso === 'bloqueio') await bloquear(id)
      else await env.DB.prepare("INSERT INTO denuncias (id, criada_em, sala, denunciante_id, denunciado_id, denunciado_apelido, motivo, conversa) VALUES (?, ?, 'geral', 'z', ?, 'Fugiu', 'spam', '[]')").bind(id, Date.now(), id).run()
      expect((await apagar(cookieOf(res))).status).toBe(204)
      expect(await linhas('usuarios', 'id', id)).toMatchObject([{ apelido: null }])
      expect(await linhas('cadastros', 'usuario_id', id)).toEqual([])
      expect(await (await google(`g-${caso}`)).json()).toMatchObject({ id, apelido: null })
    }
  })

  test('o vínculo guardado some na limpeza diária quando nada mais o segura', async () => {
    const ids: Record<string, string> = {}
    for (const caso of ['solta', 'presa', 'recente', 'ativa']) {
      ids[caso] = (await (await google(`g-limpeza-${caso}`)).json<any>()).id
      if (caso !== 'recente') await env.DB.prepare('UPDATE usuarios SET criado_em = 1 WHERE id = ?').bind(ids[caso]).run()
    }
    await bloquear(ids.presa!)
    await env.DB.prepare("UPDATE usuarios SET apelido = 'Ativa' WHERE id = ?").bind(ids.ativa).run()
    await worker.scheduled(createScheduledController(), env)
    expect(await linhas('usuarios', 'id', ids.solta!)).toEqual([])
    for (const caso of ['presa', 'recente', 'ativa']) expect(await linhas('usuarios', 'id', ids[caso]!), caso).toHaveLength(1)
  })

  test('sem sessão, as rotas da conta dão 401', async () => {
    expect((await call('GET', '/api/conta')).status).toBe(401)
    expect((await apagar('')).status).toBe(401)
  })
})

test('cada visita renova a sessão', async () => {
  const cookie = cookieOf(await entrar({ apelido: 'Volta' }))
  expect((await eu(cookie)).headers.get('set-cookie')).toMatch(/^sessao=.+Max-Age=2592000/)
  expect((await eu('')).headers.get('set-cookie')).toBeNull()
})

describe('sessões', () => {
  const sair = (cookie: string) => call('POST', '/auth/sair', { headers: { cookie } })

  test('sair cancela também as cópias do cookie, e as já renovadas', async () => {
    const cookie = cookieOf(await entrar({ apelido: 'Copia' }))
    const renovada = cookieOf(await eu(cookie))
    expect((await sair(cookie)).status).toBe(204)
    for (const c of [cookie, renovada]) expect((await eu(c)).status).toBe(401)
    expect((await sair('')).status).toBe(204)
  })

  test('ligar o Google cancela o cookie de antes, e o novo vale', async () => {
    const antes = cookieOf(await entrar({ apelido: 'Antes' }))
    const depois = cookieOf(await google('g-sessao', antes))
    expect((await eu(antes)).status).toBe(401)
    expect((await eu(depois)).status).toBe(200)
  })

  test('sessão de antes desta mudança continua valendo', async () => {
    const { id } = await (await entrar({ apelido: 'Veterana' })).json<any>()
    const { SignJWT } = await import('jose')
    const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(id).setIssuedAt().setExpirationTime('30d')
      .sign(new TextEncoder().encode(env.SESSION_SECRET))
    expect((await eu(`sessao=${token}`)).status).toBe(200)
  })

  test('renovar não passa de um ano desde a entrada', async () => {
    const { id } = await (await entrar({ apelido: 'Fiel' })).json<any>()
    const ha = async (dias: number) =>
      `sessao=${await createSession(id, env.SESSION_SECRET!, { inicio: Math.floor(Date.now() / 1000) - dias * 86400 })}`
    expect((await eu(await ha(366))).status).toBe(401)
    const quase = await eu(await ha(364))
    expect(quase.status).toBe(200)
    const payload = JSON.parse(atob(cookieOf(quase).split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')))
    expect(Date.now() / 1000 - payload.inicio).toBeGreaterThan(363 * 86400)
  })
})

describe('com o jogo aberto em outra aba', () => {
  test('apagar a conta, sair ou trocar por outra tira da partida', async () => {
    const acoes: [string, (cookie: string) => Promise<Response>][] = [
      ['apagar', apagar],
      ['sair', (cookie) => call('POST', '/auth/sair', { headers: { cookie } })],
      ['trocar', async (cookie) => { await google('g-aba'); return google('g-aba', cookie) }],
    ]
    for (const [nome, agir] of acoes) {
      const cookie = cookieOf(await entrar({ apelido: 'Duas Abas' }))
      const aba = await connect(cookie)
      expect((await agir(cookie)).ok, nome).toBe(true)
      expect(await aba.closed, nome).toBe(4004)
    }
  })

  test('sair no meio da entrada em outra aba não deixa a conexão passar', async () => {
    const { userId } = await login('meio-da-entrada')
    const lobby = env.LOBBY.get(env.LOBBY.idFromName('pt-BR'))
    const nome = await lobby.assign(userId)
    // O Worker conferiu a versão 0; antes de a sala aceitar, a pessoa saiu.
    await env.DB.prepare('UPDATE usuarios SET sessao = 1 WHERE id = ?').bind(userId).run()
    const conectar = async (versao: string) => {
      const headers = { upgrade: 'websocket', 'x-sala': nome, 'x-usuario': userId, 'x-apelido': 'meio', 'x-versao': versao }
      return new TestSocket((await env.ROOM.get(env.ROOM.idFromName(nome)).fetch('https://sala/', { headers })).webSocket!)
    }
    expect(await (await conectar('0')).closed).toBe(4004)
    const valida = await conectar('1')
    await valida.next('estado')
    await runDurableObjectAlarm(env.ROOM.get(env.ROOM.idFromName(nome)))
    await valida.next('fase')
  })

  test('se fechar o jogo falhou, a próxima troca de fase tira', async () => {
    for (const mudanca of ['UPDATE usuarios SET sessao = sessao + 1 WHERE id = ?', 'DELETE FROM usuarios WHERE id = ?']) {
      const { cookie, userId } = await login('fase-tira')
      const aba = await connect(cookie)
      const [nome] = await env.LOBBY.get(env.LOBBY.idFromName('pt-BR')).roomsOf(userId)
      await env.DB.prepare(mudanca).bind(userId).run()
      await runDurableObjectAlarm(env.ROOM.get(env.ROOM.idFromName(nome!)))
      expect(await aba.closed, mudanca).toBe(4004)
    }
  })

  test('denúncia tardia ainda alcança a conta Google', async () => {
    const vitima = await login('vitima-tardia')
    const sv = await connect(vitima.cookie)
    const { id: contaId } = await (await google('g-tardia')).json<any>()

    const chegar = async (cookie: string, id: string) => {
      const s = await connect(cookie)
      s.send({ tipo: 'conversar', texto: 'ofensa' })
      for (;;) if ((await sv.next('conversa')).mensagens.some((m) => m.autorId === id)) break
    }
    // Trocou o acesso sem conta pela conta que já tinha.
    const visita = await entrar({ apelido: 'Esperto' })
    const { id: visitaId } = await visita.json<any>()
    await chegar(cookieOf(visita), visitaId)
    await google('g-tardia', cookieOf(visita))
    sv.send({ tipo: 'denunciar', jogadorId: visitaId, motivo: 'ofensa' })
    await sv.next('denuncia_recebida')
    const [d] = await linhas('denuncias', 'denunciado_id', contaId)
    expect(d!.conversa).toContain(contaId)
    expect(d!.conversa).not.toContain(visitaId)

    // Apagou a conta Google logo depois de ofender.
    const outra = await google('g-tardia-2', cookieOf(await entrar({ apelido: 'Ligeiro' })))
    const { id: outraId } = await outra.json<any>()
    await chegar(cookieOf(outra), outraId)
    await apagar(cookieOf(outra))
    sv.send({ tipo: 'denunciar', jogadorId: outraId, motivo: 'ofensa' })
    await sv.next('denuncia_recebida')
    expect((await (await google('g-tardia-2')).json<any>()).id).toBe(outraId)
  })

  test('a limpeza diária apaga o vínculo e a troca depois de um dia', async () => {
    const conta = await google('g-faxina', cookieOf(await entrar({ apelido: 'Faxina' })))
    const { id } = await conta.json<any>()
    await env.DB.prepare('UPDATE usuarios SET criado_em = 1 WHERE id = ?').bind(id).run()
    await env.DB.prepare("INSERT INTO trocas VALUES ('t-velha', 'x', 1), ('t-nova', 'x', ?)").bind(Date.now()).run()
    await apagar(cookieOf(conta))
    const faxina = () => worker.scheduled(createScheduledController(), env)
    await faxina()
    expect(await linhas('usuarios', 'id', id)).toHaveLength(1)
    expect(await linhas('trocas', 'antigo_id', 't-velha')).toEqual([])
    expect(await linhas('trocas', 'antigo_id', 't-nova')).toHaveLength(1)
    await env.DB.prepare('UPDATE usuarios SET apagada_em = 1 WHERE id = ?').bind(id).run()
    await faxina()
    expect(await linhas('usuarios', 'id', id)).toEqual([])
  })
})

describe('aceite dos termos', () => {
  test('sem aceite não entra em sala nem escreve a frase do dia; aceitar libera', async () => {
    const res = await call('POST', '/auth/anonimo', { body: { apelido: 'Calada' } })
    const cookie = cookieOf(res)
    expect(await res.json()).toMatchObject({ aceitar: true })
    const frase = () => call('POST', '/api/dia/frase', { body: { dia: '2000-01-01', texto: 'x' }, headers: { cookie } })
    await expect(connect(cookie)).rejects.toThrow('403')
    expect([(await frase()).status, await (await frase()).json()]).toEqual([403, { motivo: 'termos' }])
    expect((await call('POST', '/api/termos')).status).toBe(401)
    expect((await call('POST', '/api/termos', { headers: { cookie } })).status).toBe(204)
    expect(await (await eu(cookie)).json()).not.toHaveProperty('aceitar')
    expect((await frase()).status).toBe(409)
    ;(await connect(cookie)).close()
  })

  test('conta apagada e refeita aceita de novo', async () => {
    const cookie = cookieOf(await google('g-recomeca', cookieOf(await entrar({ apelido: 'Recomeça' }))))
    await apagar(cookie)
    expect(await (await google('g-recomeca')).json()).toMatchObject({ aceitar: true })
  })
})
