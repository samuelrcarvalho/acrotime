import { env } from 'cloudflare:workers'
import { createScheduledController } from 'cloudflare:test'
import { beforeEach, describe, expect, test } from 'vitest'
import { getPack } from '@acrotime/game-core'
import worker from '../src/index'
import { diaDe } from '../src/contagem'
import { abrirVotacao, denunciarFrase, enviarFrase, lerDia, limparDias, votar } from '../src/dia'
import { call, cookieOf, login } from './helpers'

const pack = getPack('pt-BR')!
const DIA_MS = 24 * 3_600_000
/** Meio-dia em Brasília. */
const HOJE = Date.parse('2027-03-10T15:00:00Z')
const dia = '2027-03-10'

beforeEach(async () => {
  await env.DB.batch(['dias', 'frases_do_dia', 'votacoes_do_dia', 'denuncias_do_dia', 'bloqueios'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)))
})

const frase = (sigla: string, sufixo = 'ato') => [...sigla].map((l) => l + sufixo).join(' ')
/** Alguém que já escreveu hoje. */
async function autor(nome: string, agora = HOJE) {
  const { userId, cookie } = await login(nome)
  const { sigla } = await lerDia(env.DB, pack, null, agora)
  const r = await enviarFrase(env.DB, pack, userId, diaDe(agora), frase(sigla, `ato${nome}`), agora)
  if (!r.ok) throw new Error(r.motivo)
  const { id } = (await env.DB.prepare('SELECT id FROM frases_do_dia WHERE autor_id = ? AND dia = ?').bind(userId, diaDe(agora)).first<{ id: string }>())!
  return { userId, cookie, id }
}
const abrir = async (eleitor: string, agora = HOJE) => {
  const v = await abrirVotacao(env.DB, eleitor, agora)
  if (!v.ok) throw new Error(v.motivo)
  return v
}

describe('a sigla do dia', () => {
  test('é a mesma para todos e muda à meia-noite de Brasília', async () => {
    const [a, b] = await Promise.all([lerDia(env.DB, pack, null, HOJE), lerDia(env.DB, pack, 'alguem', HOJE)])
    expect(a.sigla).toHaveLength(4)
    expect([b.sigla, b.tema]).toEqual([a.sigla, a.tema])
    const fim = Date.parse('2027-03-11T03:00:00Z')
    expect(a.terminaEm).toBe(fim)
    expect((await lerDia(env.DB, pack, null, fim - 1)).dia).toBe(dia)
    expect((await lerDia(env.DB, pack, null, fim)).dia).toBe('2027-03-11')
  })

  test('o tema não repete nos dias seguintes', async () => {
    const temas = []
    for (let i = 0; i < 12; i++) temas.push((await lerDia(env.DB, pack, null, HOJE + i * DIA_MS)).tema)
    expect(new Set(temas).size).toBe(12)
  })
})

describe('escrever', () => {
  test('uma frase por pessoa, com as regras do jogo', async () => {
    const { userId } = await login('ana')
    const { sigla } = await lerDia(env.DB, pack, userId, HOJE)
    const enviar = (texto: string, d = dia) => enviarFrase(env.DB, pack, userId, d, texto, HOJE)
    expect(await enviar('nada a ver')).toMatchObject({ ok: false, motivo: 'iniciais' })
    expect(await enviar(frase(sigla), '2027-03-09')).toEqual({ ok: false, motivo: 'outro_dia' })
    expect(await enviar(frase(sigla))).toEqual({ ok: true, texto: frase(sigla) })
    expect(await enviar(frase(sigla, 'elo'))).toEqual({ ok: false, motivo: 'ja_enviou' })
    expect(await lerDia(env.DB, pack, userId, HOJE)).toMatchObject({ suaFrase: frase(sigla), frases: 1 })
  })
})

describe('votar', () => {
  test('mostra até 4, sem a própria e sem dizer de quem são', async () => {
    const todos = []
    for (const n of ['ana', 'bia', 'caio', 'davi', 'edu', 'fabi']) todos.push(await autor(n))
    const v = await abrir(todos[0]!.userId)
    expect(v.dia).toBe(dia)
    expect(v.frases).toHaveLength(4)
    expect(v.frases.map((f) => f.id)).not.toContain(todos[0]!.id)
    expect(Object.keys(v.frases[0]!).sort()).toEqual(['id', 'texto'])
    // Recarregar a página não troca as frases.
    expect((await abrir(todos[0]!.userId)).frases.map((f) => f.id).sort()).toEqual(v.frases.map((f) => f.id).sort())
  })

  test('não repete frase e acaba quando sobra menos de duas', async () => {
    for (const n of ['ana', 'bia', 'caio', 'davi', 'edu', 'fabi', 'gabi']) await autor(n)
    const { userId } = await login('leitor')
    const vistas: string[] = []
    for (let i = 0; i < 2; i++) {
      const v = await abrir(userId)
      vistas.push(...v.frases.map((f) => f.id))
      expect(await votar(env.DB, userId, v.id, v.frases[0]!.id, HOJE)).toBe(true)
    }
    expect(new Set(vistas).size).toBe(7)
    expect(await abrirVotacao(env.DB, userId, HOJE)).toEqual({ ok: false, motivo: 'sem_frases' })
  })

  test('no máximo 5 votações por dia', async () => {
    const { sigla } = await lerDia(env.DB, pack, null, HOJE)
    await env.DB.batch(Array.from({ length: 30 }, (_, i) =>
      env.DB.prepare('INSERT INTO frases_do_dia (id, dia, autor_id, texto, criada_em) VALUES (?, ?, ?, ?, 1)').bind(`f${i}`, dia, `u${i}`, frase(sigla))))
    const { userId } = await login('leitor')
    for (let i = 0; i < 5; i++) {
      const v = await abrir(userId)
      await votar(env.DB, userId, v.id, v.frases[0]!.id, HOJE)
    }
    expect(await abrirVotacao(env.DB, userId, HOJE)).toEqual({ ok: false, motivo: 'limite' })
    expect((await lerDia(env.DB, pack, userId, HOJE)).votacoes).toBe(5)
  })

  test('cada votação vale um voto, só de quem a abriu, numa das frases dela e no mesmo dia', async () => {
    const a = await autor('ana')
    const b = await autor('bia')
    const { userId } = await login('leitor')
    const v = await abrir(userId)
    expect(await votar(env.DB, a.userId, v.id, b.id, HOJE)).toBe(false)
    expect(await votar(env.DB, userId, v.id, 'inventada', HOJE)).toBe(false)
    expect(await votar(env.DB, userId, v.id, a.id, HOJE + DIA_MS)).toBe(false)
    const juntos = await Promise.all([a.id, a.id, b.id].map((id) => votar(env.DB, userId, v.id, id, HOJE)))
    expect(juntos.filter(Boolean)).toHaveLength(1)
    const { results } = await env.DB.prepare('SELECT exibicoes, votos FROM frases_do_dia').all<{ exibicoes: number; votos: number }>()
    expect(results.map((r) => r.exibicoes)).toEqual([1, 1])
    expect(results.reduce((n, r) => n + r.votos, 0)).toBe(1)
  })
})

describe('resultado', () => {
  const amanha = HOJE + DIA_MS
  const numeros = (id: string, votos: number, exibicoes: number) =>
    env.DB.prepare('UPDATE frases_do_dia SET votos = ?, exibicoes = ? WHERE id = ?').bind(votos, exibicoes, id).run()

  test('no dia seguinte saem as três primeiras, por votos sobre exibições, com o nome', async () => {
    const [a, b, c, d] = [await autor('ana'), await autor('bia'), await autor('caio'), await autor('davi')]
    await numeros(a.id, 3, 10)
    await numeros(b.id, 2, 4)
    await numeros(c.id, 5, 10)
    await numeros(d.id, 0, 9)
    expect((await lerDia(env.DB, pack, null, HOJE)).ontem).toBeNull()
    const { ontem } = await lerDia(env.DB, pack, a.userId, amanha)
    expect(ontem!.dia).toBe(dia)
    expect(ontem!.frases.map((f) => [f.apelido, f.votos, f.sua])).toEqual([['caio', 5, false], ['bia', 2, false], ['ana', 3, true]])
  })

  test('sem voto nenhum, mostra as que existem', async () => {
    await autor('ana')
    expect((await lerDia(env.DB, pack, null, amanha)).ontem!.frases).toMatchObject([{ apelido: 'ana', votos: 0 }])
  })

  test('frase de quem foi bloqueado ou apagou a conta não aparece', async () => {
    const a = await autor('ana')
    const b = await autor('bia')
    await env.DB.prepare("INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) VALUES (?, 'X', 1, 'teste')").bind(a.userId).run()
    expect((await call('DELETE', '/api/conta', { headers: { cookie: b.cookie } })).status).toBe(204)
    expect((await lerDia(env.DB, pack, null, amanha)).ontem).toBeNull()
    expect(await env.DB.prepare('SELECT id FROM frases_do_dia WHERE autor_id = ?').bind(b.userId).first()).toBeNull()
  })
})

describe('denúncia', () => {
  const visiveis = async () => (await lerDia(env.DB, pack, null, HOJE)).frases

  test('duas pessoas diferentes escondem a frase; a mesma duas vezes, não', async () => {
    const a = await autor('ana')
    expect(await denunciarFrase(env.DB, a.userId, a.id, HOJE)).toBe(false)
    expect(await denunciarFrase(env.DB, 'x', 'inventada', HOJE)).toBe(false)
    await denunciarFrase(env.DB, 'x', a.id, HOJE)
    await denunciarFrase(env.DB, 'x', a.id, HOJE)
    expect(await visiveis()).toBe(1)
    await denunciarFrase(env.DB, 'y', a.id, HOJE)
    expect(await visiveis()).toBe(0)
  })

  test('frase escondida no meio da votação sai dela', async () => {
    const todos = [await autor('ana'), await autor('bia'), await autor('caio')]
    const { userId } = await login('leitor')
    const v = await abrir(userId)
    await denunciarFrase(env.DB, 'x', todos[0]!.id, HOJE)
    await denunciarFrase(env.DB, 'y', todos[0]!.id, HOJE)
    expect(await votar(env.DB, userId, v.id, todos[0]!.id, HOJE)).toBe(false)
    expect((await abrir(userId)).frases.map((f) => f.id).sort()).toEqual([todos[1]!.id, todos[2]!.id].sort())
  })

  test('a administração vê, libera, remove e bloqueia', async () => {
    const [a, b, c] = [await autor('ana'), await autor('bia'), await autor('caio')]
    for (const f of [a, b, c]) for (const x of ['x', 'y']) await denunciarFrase(env.DB, x, f.id, HOJE)
    const cookie = cookieOf(await call('POST', '/api/admin/entrar', { body: { dev: 'chefe@teste.local' } }))
    const decidir = (id: string, acao: string) => call('POST', '/api/admin/frases', { headers: { cookie }, body: { id, acao } })
    const painel = async () => (await (await call('GET', '/api/admin/painel', { headers: { cookie } })).json<any>()).frases
    expect(await painel()).toHaveLength(3)
    expect((await painel()).find((f: any) => f.id === a.id)).toMatchObject({ apelido: 'ana', denuncias: 2, escondida: true })
    expect((await decidir(a.id, 'outra')).status).toBe(400)
    expect((await decidir('nada', 'liberar')).status).toBe(404)
    expect((await decidir(a.id, 'liberar')).status).toBe(204)
    expect((await decidir(b.id, 'remover')).status).toBe(204)
    expect((await decidir(c.id, 'bloquear')).status).toBe(204)
    expect(await painel()).toEqual([])
    expect(await env.DB.prepare('SELECT 1 FROM bloqueios WHERE usuario_id = ?').bind(c.userId).first()).not.toBeNull()
    await denunciarFrase(env.DB, 'z', a.id, HOJE)
    expect(await visiveis()).toBe(1)
    expect((await call('POST', '/api/admin/frases', { body: { id: a.id, acao: 'remover' } })).status).toBe(401)
  })
})

describe('conta', () => {
  test('quem passa para a conta Google que já tinha leva a frase junto', async () => {
    const google = await login('zeca')
    const convidado = await call('POST', '/auth/anonimo', { body: { apelido: 'Zeca' } })
    const cookie = cookieOf(convidado)
    const { id } = await convidado.json<{ id: string }>()
    const { sigla } = await lerDia(env.DB, pack, null, HOJE)
    await enviarFrase(env.DB, pack, id, dia, frase(sigla), HOJE)
    await call('POST', '/auth/dev', { body: { nome: 'zeca' }, headers: { cookie } })
    expect((await lerDia(env.DB, pack, google.userId, HOJE)).suaFrase).toBe(frase(sigla))
  })

  test('a limpeza diária apaga o que passou de 30 dias', async () => {
    await autor('ana', HOJE - 31 * DIA_MS)
    await autor('bia', HOJE - 29 * DIA_MS)
    await limparDias(env.DB, HOJE)
    expect((await env.DB.prepare('SELECT dia FROM frases_do_dia').all()).results).toHaveLength(1)
    await worker.scheduled!(createScheduledController(), env)
  })
})

describe('pela rede', () => {
  test('ver é livre; escrever, votar e denunciar pedem nome e não aceitam bloqueado', async () => {
    const res = await call('GET', '/api/dia')
    expect(res.headers.get('cache-control')).toBe('no-store')
    const { dia: hoje, sigla } = await res.json<any>()
    const rotas = [['frase', { dia: hoje, texto: frase(sigla) }], ['votacao', {}], ['voto', { votacaoId: 'a', fraseId: 'b' }], ['denuncia', { fraseId: 'b' }]] as const
    const { cookie, userId } = await login('ana')
    for (const [r, body] of rotas) expect((await call('POST', `/api/dia/${r}`, { body })).status, r).toBe(401)
    expect((await call('POST', '/api/dia/frase', { body: { dia: hoje, texto: frase(sigla) }, headers: { cookie } })).status).toBe(200)
    expect(await (await call('POST', '/api/dia/frase', { body: { dia: hoje, texto: frase(sigla) }, headers: { cookie } })).json()).toEqual({ motivo: 'ja_enviou' })
    expect((await call('POST', '/api/dia/frase', { body: { texto: 5 }, headers: { cookie } })).status).toBe(400)
    expect(await (await call('POST', '/api/dia/votacao', { headers: { cookie } })).json()).toEqual({ motivo: 'sem_frases' })
    expect((await call('POST', '/api/dia/voto', { body: { votacaoId: 'a', fraseId: 'b' }, headers: { cookie } })).status).toBe(409)
    await env.DB.prepare("INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) VALUES (?, 'X', 1, 'teste')").bind(userId).run()
    for (const [r, body] of rotas) expect((await call('POST', `/api/dia/${r}`, { body, headers: { cookie } })).status, r).toBe(403)
  })

  test('a página existe e a inicial leva a ela', async () => {
    expect((await env.ASSETS.fetch('https://acrotime.test/dia')).status).toBe(200)
    expect(await (await call('GET', '/')).text()).toContain('href="/dia"')
    expect(await (await call('GET', '/sitemap.xml')).text()).toContain('/dia</loc>')
  })
})
