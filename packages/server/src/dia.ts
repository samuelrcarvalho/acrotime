import { checkPhrase, drawAcronym, drawTheme, shuffle, type LanguagePack, type PhraseError } from '@acrotime/game-core'
import { DIA_MS, diaDe } from './contagem'
import type { User } from './users'

const LETRAS = 4
const POR_VOTACAO = 4
const VOTACOES = 5
const DIAS_GUARDADOS = 30
/** Com este tanto de pessoas denunciando, a frase some até a administração decidir. */
const DENUNCIAS_PARA_ESCONDER = 2

/** Condição para a frase `f` aparecer. */
const VISIVEL = `(f.decisao = 'liberada' OR (f.decisao IS NULL
  AND (SELECT COUNT(*) FROM denuncias_do_dia d WHERE d.frase_id = f.id) < ${DENUNCIAS_PARA_ESCONDER}))
  AND f.autor_id NOT IN (SELECT usuario_id FROM bloqueios)`

interface Sorteio {
  dia: string
  sigla: string
  tema: string
  universo: string | null
}

const lerSorteio = (db: D1Database, dia: string) =>
  db.prepare('SELECT dia, sigla, tema, universo FROM dias WHERE dia = ?').bind(dia).first<Sorteio>()

/** O primeiro que chega no dia sorteia; se dois chegam juntos, vale um só. */
async function sorteioDe(db: D1Database, pack: LanguagePack, dia: string): Promise<Sorteio> {
  const pronto = await lerSorteio(db, dia)
  if (pronto) return pronto
  const { results } = await db.prepare('SELECT tema FROM dias').all<{ tema: string }>()
  const tema = drawTheme(results.map((r) => r.tema), pack, Math.random)
  await db.prepare('INSERT INTO dias (dia, sigla, tema, universo) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(dia, drawAcronym(LETRAS, pack, Math.random), tema.text, tema.universe).run()
  return (await lerSorteio(db, dia))!
}

/** As três primeiras de um dia que já acabou, ou null se não sobrou nenhuma para mostrar. */
async function resultadoDe(db: D1Database, dia: string, euId: string | null) {
  const sorteio = await lerSorteio(db, dia)
  if (!sorteio) return null
  const { results } = await db.prepare(
    `SELECT f.id, f.texto, f.votos, f.autor_id AS autorId, u.apelido FROM frases_do_dia f JOIN usuarios u ON u.id = f.autor_id
     WHERE f.dia = ? AND u.apelido IS NOT NULL AND ${VISIVEL}
     ORDER BY CAST(f.votos AS REAL) / MAX(f.exibicoes, 1) DESC, f.votos DESC, f.criada_em LIMIT 3`)
    .bind(dia).all<{ id: string; texto: string; votos: number; autorId: string; apelido: string }>()
  if (results.length === 0) return null
  return { ...sorteio, frases: results.map(({ autorId, ...f }) => ({ ...f, sua: autorId === euId })) }
}

/** O que a página do dia mostra. */
export async function lerDia(db: D1Database, pack: LanguagePack, euId: string | null, agora: number) {
  const dia = diaDe(agora)
  const [sorteio, ontem, total, minha, votacoes] = await Promise.all([
    sorteioDe(db, pack, dia),
    resultadoDe(db, diaDe(agora - DIA_MS), euId),
    db.prepare(`SELECT COUNT(*) AS n FROM frases_do_dia f WHERE f.dia = ? AND ${VISIVEL}`).bind(dia).first<{ n: number }>(),
    db.prepare('SELECT texto FROM frases_do_dia WHERE dia = ? AND autor_id = ?').bind(dia, euId).first<{ texto: string }>(),
    db.prepare('SELECT COUNT(*) AS n FROM votacoes_do_dia WHERE dia = ? AND eleitor_id = ? AND votada_em IS NOT NULL').bind(dia, euId).first<{ n: number }>(),
  ])
  return {
    ...sorteio, agora, terminaEm: Date.parse(`${dia}T03:00:00Z`) + DIA_MS,
    frases: total!.n, suaFrase: minha?.texto ?? null, votacoes: votacoes!.n, maximo: VOTACOES, ontem,
  }
}

type Envio = { ok: true; texto: string } | { ok: false; motivo: PhraseError | 'outro_dia' | 'ja_enviou' }

/** `dia` é o que a pessoa tinha na tela: à meia-noite a sigla muda. */
export async function enviarFrase(db: D1Database, pack: LanguagePack, autorId: string, dia: string, texto: string, agora: number): Promise<Envio> {
  if (dia !== diaDe(agora)) return { ok: false, motivo: 'outro_dia' }
  const check = checkPhrase(texto, (await sorteioDe(db, pack, dia)).sigla, pack)
  if (!check.ok) return { ok: false, motivo: check.reason }
  const { meta } = await db.prepare('INSERT INTO frases_do_dia (id, dia, autor_id, texto, criada_em) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(crypto.randomUUID(), dia, autorId, check.text, agora).run()
  return meta.changes > 0 ? { ok: true, texto: check.text } : { ok: false, motivo: 'ja_enviou' }
}

interface Opcao {
  id: string
  texto: string
}

/** As frases da lista que a pessoa ainda pode ver e escolher. */
const opcoesDe = async (db: D1Database, ids: string, eleitorId: string) =>
  (await db.prepare(`SELECT f.id, f.texto FROM frases_do_dia f WHERE f.id IN (SELECT value FROM json_each(?)) AND f.autor_id <> ? AND ${VISIVEL}`)
    .bind(ids, eleitorId).all<Opcao>()).results

/** Devolve a votação aberta da pessoa ou monta outra, com as frases menos mostradas primeiro. */
export async function abrirVotacao(db: D1Database, eleitorId: string, agora: number):
  Promise<{ ok: true; dia: string; id: string; numero: number; frases: Opcao[] } | { ok: false; motivo: 'limite' | 'sem_frases' }> {
  const dia = diaDe(agora)
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { results } = await db.prepare('SELECT id, numero, frases, votada_em AS votadaEm FROM votacoes_do_dia WHERE dia = ? AND eleitor_id = ? ORDER BY numero')
      .bind(dia, eleitorId).all<{ id: string; numero: number; frases: string; votadaEm: number | null }>()
    const aberta = results.find((v) => v.votadaEm === null)
    if (aberta) {
      const frases = await opcoesDe(db, aberta.frases, eleitorId)
      if (frases.length >= 2) return { ok: true, dia, id: aberta.id, numero: aberta.numero, frases }
      // Esconderam frases enquanto ela estava aberta.
      await db.prepare('DELETE FROM votacoes_do_dia WHERE id = ? AND votada_em IS NULL').bind(aberta.id).run()
      continue
    }
    if (results.length >= VOTACOES) return { ok: false, motivo: 'limite' }
    const vistas = JSON.stringify(results.flatMap((v) => JSON.parse(v.frases) as string[]))
    const { results: frases } = await db.prepare(
      `SELECT f.id, f.texto FROM frases_do_dia f WHERE f.dia = ? AND f.autor_id <> ? AND f.id NOT IN (SELECT value FROM json_each(?)) AND ${VISIVEL}
       ORDER BY f.exibicoes, RANDOM() LIMIT ${POR_VOTACAO}`)
      .bind(dia, eleitorId, vistas).all<Opcao>()
    if (frases.length < 2) return { ok: false, motivo: 'sem_frases' }
    const nova = { id: crypto.randomUUID(), numero: results.length + 1, frases: shuffle(frases, Math.random) }
    const { meta } = await db.prepare('INSERT INTO votacoes_do_dia (id, dia, eleitor_id, numero, frases) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(nova.id, dia, eleitorId, nova.numero, JSON.stringify(frases.map((f) => f.id))).run()
    // Sem inserir, outra aba abriu a mesma votação: vale a dela.
    if (meta.changes > 0) return { ok: true, dia, ...nova }
  }
  return { ok: false, motivo: 'sem_frases' }
}

/** false se a votação não é desta pessoa, já acabou ou não tem essa frase. */
export async function votar(db: D1Database, eleitorId: string, votacaoId: string, fraseId: string, agora: number): Promise<boolean> {
  const votacao = await db.prepare('SELECT frases FROM votacoes_do_dia WHERE id = ? AND eleitor_id = ? AND dia = ?')
    .bind(votacaoId, eleitorId, diaDe(agora)).first<{ frases: string }>()
  if (!votacao) return false
  const opcoes = await opcoesDe(db, votacao.frases, eleitorId)
  if (!opcoes.some((f) => f.id === fraseId)) return false
  const { meta } = await db.prepare('UPDATE votacoes_do_dia SET votada_em = ? WHERE id = ? AND votada_em IS NULL').bind(agora, votacaoId).run()
  if (meta.changes === 0) return false
  await db.prepare('UPDATE frases_do_dia SET exibicoes = exibicoes + 1, votos = votos + (id = ?) WHERE id IN (SELECT value FROM json_each(?))')
    .bind(fraseId, JSON.stringify(opcoes.map((f) => f.id))).run()
  return true
}

/** Só frase que está no site: a de hoje e a de ontem. false se não é uma delas ou se é da própria pessoa. */
export async function denunciarFrase(db: D1Database, denuncianteId: string, fraseId: string, agora: number): Promise<boolean> {
  const frase = await db.prepare('SELECT 1 FROM frases_do_dia WHERE id = ? AND autor_id <> ? AND dia >= ?')
    .bind(fraseId, denuncianteId, diaDe(agora - DIA_MS)).first()
  if (!frase) return false
  await db.prepare('INSERT INTO denuncias_do_dia (frase_id, denunciante_id, criada_em) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(fraseId, denuncianteId, agora).run()
  return true
}

// --- administração ---

/** Denunciadas que ainda esperam decisão, da mais antiga para a mais nova. */
export async function frasesDenunciadas(db: D1Database) {
  const { results } = await db.prepare(
    `SELECT f.id, f.dia, f.texto, u.apelido, (SELECT COUNT(*) FROM denuncias_do_dia d WHERE d.frase_id = f.id) AS denuncias
     FROM frases_do_dia f JOIN usuarios u ON u.id = f.autor_id
     WHERE f.decisao IS NULL AND f.id IN (SELECT frase_id FROM denuncias_do_dia) AND f.autor_id NOT IN (SELECT usuario_id FROM bloqueios)
     ORDER BY f.criada_em LIMIT 100`)
    .all<{ id: string; dia: string; texto: string; apelido: string; denuncias: number }>()
  return results.map((f) => ({ ...f, escondida: f.denuncias >= DENUNCIAS_PARA_ESCONDER }))
}

/** Devolve quem escreveu, ou null se a frase não existe mais. */
export async function decidirFrase(db: D1Database, id: string, decisao: 'liberada' | 'removida'): Promise<string | null> {
  return (await db.prepare('UPDATE frases_do_dia SET decisao = ? WHERE id = ? RETURNING autor_id AS autor').bind(decisao, id).first<{ autor: string }>())?.autor ?? null
}

// --- contas e limpeza ---

/** Para rodar junto com o fim de uma conta. As denúncias que a pessoa fez ficam até a frase sair. */
export const apagarDoDia = (db: D1Database, id: string) => [
  db.prepare('DELETE FROM denuncias_do_dia WHERE frase_id IN (SELECT id FROM frases_do_dia WHERE autor_id = ?)').bind(id),
  db.prepare('DELETE FROM frases_do_dia WHERE autor_id = ?').bind(id),
  db.prepare('DELETE FROM votacoes_do_dia WHERE eleitor_id = ?').bind(id),
]

/** A pessoa passou para a conta que já tinha. No dia em que as duas jogaram, vale a que existia. */
export async function levarDoDia(db: D1Database, antigo: string, novo: string): Promise<void> {
  await db.batch([
    db.prepare('UPDATE OR IGNORE frases_do_dia SET autor_id = ? WHERE autor_id = ?').bind(novo, antigo),
    db.prepare('UPDATE OR IGNORE votacoes_do_dia SET eleitor_id = ? WHERE eleitor_id = ?').bind(novo, antigo),
    db.prepare('UPDATE OR IGNORE denuncias_do_dia SET denunciante_id = ? WHERE denunciante_id = ?').bind(novo, antigo),
  ])
}

export async function limparDias(db: D1Database, agora: number): Promise<void> {
  const limite = diaDe(agora - DIAS_GUARDADOS * DIA_MS)
  await db.batch([
    db.prepare('DELETE FROM denuncias_do_dia WHERE frase_id IN (SELECT id FROM frases_do_dia WHERE dia < ?)').bind(limite),
    db.prepare('DELETE FROM frases_do_dia WHERE dia < ?').bind(limite),
    db.prepare('DELETE FROM dias WHERE dia < ?').bind(limite),
    // Só servem no próprio dia.
    db.prepare('DELETE FROM votacoes_do_dia WHERE dia < ?').bind(diaDe(agora)),
  ])
}

// --- rotas ---

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const empty = (status: number) => new Response(null, { status })

interface Acesso {
  user: User | null
  bloqueado: boolean
  limitado: () => Promise<boolean>
}

/** Tudo em /api/dia. Quem chama já recusou escrita vinda de outro site. */
export async function diaApi(route: string, db: D1Database, pack: LanguagePack, body: Record<string, unknown>, { user, bloqueado, limitado }: Acesso): Promise<Response> {
  const agora = Date.now()
  if (route === 'GET /api/dia') {
    return json({ ...(await lerDia(db, pack, user?.id ?? null, agora)), apelido: user?.nick ?? null, termos: (user?.termos ?? null) !== null, bloqueado })
  }
  if (!['POST /api/dia/frase', 'POST /api/dia/votacao', 'POST /api/dia/voto', 'POST /api/dia/denuncia'].includes(route)) return empty(404)
  if (!user) return empty(401)
  if (user.nick === null || bloqueado) return empty(403)
  if (await limitado()) return empty(429)
  const { dia, texto, votacaoId, fraseId } = body
  switch (route) {
    case 'POST /api/dia/frase': {
      if (typeof dia !== 'string' || typeof texto !== 'string') return empty(400)
      if (user.termos === null) return json({ motivo: 'termos' }, 403)
      const r = await enviarFrase(db, pack, user.id, dia, texto, agora)
      return r.ok ? json({ texto: r.texto }) : json({ motivo: r.motivo }, r.motivo === 'outro_dia' || r.motivo === 'ja_enviou' ? 409 : 400)
    }
    case 'POST /api/dia/votacao': {
      const v = await abrirVotacao(db, user.id, agora)
      return v.ok ? json({ dia: v.dia, id: v.id, numero: v.numero, frases: v.frases }) : json({ motivo: v.motivo })
    }
    case 'POST /api/dia/voto':
      if (typeof votacaoId !== 'string' || typeof fraseId !== 'string') return empty(400)
      return empty((await votar(db, user.id, votacaoId, fraseId, agora)) ? 204 : 409)
    default:
      if (typeof fraseId !== 'string') return empty(400)
      return empty((await denunciarFrase(db, user.id, fraseId, agora)) ? 204 : 404)
  }
}
