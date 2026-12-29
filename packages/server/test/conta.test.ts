import { env } from 'cloudflare:workers'
import { createScheduledController } from 'cloudflare:test'
import { describe, expect, test } from 'vitest'
import worker from '../src/index'
import { call, cookieOf } from './helpers'

const entrar = (body: object) => call('POST', '/auth/anonimo', { body })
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
