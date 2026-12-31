import { apagarDoDia, levarDoDia } from './dia'
import { estaBloqueado } from './moderacao'

export interface User {
  id: string
  nick: string | null
  /** Versão das sessões que valem. */
  versao: number
  /** Quando aceitou os termos; null em quem ainda não aceitou. */
  termos: number | null
}

const COLUMNS = 'id, apelido AS nick, sessao AS versao, termos_em AS termos'
/** Marcador que ocupa a coluna do Google em quem entrou sem conta. */
const SEM_CONTA = 'anonimo:'
const DIA_MS = 24 * 60 * 60 * 1000

/** O e-mail arrumado, ou null se está malfeito. Só confere a forma: ninguém confirma que a caixa existe. */
export function lerEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email) ? email : null
}

/** Quem entra só com o nome, com ou sem e-mail. */
export async function createGuest(db: D1Database, nick: string, email: string | null, aceitou: boolean, now: number): Promise<User> {
  const termos = aceitou ? now : null
  const id = crypto.randomUUID()
  await db.batch([
    db.prepare('INSERT INTO usuarios (id, google_sub, apelido, criado_em, termos_em) VALUES (?, ?, ?, ?, ?)').bind(id, SEM_CONTA + id, nick, now, termos),
    ...(email ? [db.prepare('INSERT INTO cadastros (usuario_id, email, criado_em) VALUES (?, ?, ?)').bind(id, email, now)] : []),
  ])
  return { id, nick, versao: 0, termos }
}

async function findOrCreateUser(db: D1Database, googleSub: string, now: number): Promise<User> {
  await db
    .prepare('INSERT INTO usuarios (id, google_sub, criado_em) VALUES (?, ?, ?) ON CONFLICT (google_sub) DO NOTHING')
    .bind(crypto.randomUUID(), googleSub, now)
    .run()
  return (await bySub(db, googleSub))!
}

const bySub = (db: D1Database, googleSub: string) =>
  db.prepare(`SELECT ${COLUMNS} FROM usuarios WHERE google_sub = ?`).bind(googleSub).first<User>()

/**
 * Entrada com Google. Quem jogava sem conta neste aparelho passa a tê-la, com o mesmo nome; se a conta já existia,
 * vale a que existia. Bloqueio e denúncias vão junto nos dois casos.
 */
export async function entrarComGoogle(db: D1Database, googleSub: string, atual: User | null, now: number): Promise<User> {
  if (!atual || (await tipoDaConta(db, atual.id)) === 'google') return findOrCreateUser(db, googleSub, now)
  const ligada = await db
    .prepare('UPDATE usuarios SET google_sub = ?, sessao = sessao + 1 WHERE id = ? AND NOT EXISTS (SELECT 1 FROM usuarios WHERE google_sub = ?)')
    .bind(googleSub, atual.id, googleSub)
    .run()
  if (ligada.meta.changes > 0) return (await getUser(db, atual.id))!
  const existente = (await bySub(db, googleSub))!
  if (await estaBloqueado(db, atual.id)) {
    await db
      .prepare('INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) SELECT ?, apelido, criado_em, criado_por FROM bloqueios WHERE usuario_id = ? ON CONFLICT DO NOTHING')
      .bind(existente.id, atual.id)
      .run()
  }
  // Antes de mudar as denúncias já feitas: as que chegarem daqui em diante seguem por aqui.
  await db.prepare('INSERT INTO trocas (antigo_id, novo_id, criada_em) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(atual.id, existente.id, now).run()
  // O código é um UUID, então a troca dentro da conversa guardada não pega outra coisa.
  await db
    .prepare('UPDATE OR IGNORE denuncias SET denunciado_id = ?1, conversa = REPLACE(conversa, ?2, ?1) WHERE denunciado_id = ?2')
    .bind(existente.id, atual.id)
    .run()
  await levarDoDia(db, atual.id, existente.id)
  await apagarUsuario(db, atual.id, now)
  return existente
}

async function tipoDaConta(db: D1Database, id: string): Promise<'google' | 'nome'> {
  const row = await db.prepare('SELECT google_sub AS sub FROM usuarios WHERE id = ?').bind(id).first<{ sub: string }>()
  return row && !row.sub.startsWith(SEM_CONTA) ? 'google' : 'nome'
}

export async function lerConta(db: D1Database, user: User) {
  const email = (await db.prepare('SELECT email FROM cadastros WHERE usuario_id = ?').bind(user.id).first<{ email: string }>())?.email ?? null
  const tipo = await tipoDaConta(db, user.id)
  return { apelido: user.nick, tipo: tipo === 'nome' && email ? 'email' : tipo, email }
}

/**
 * Apaga nome e e-mail. Da conta Google sobra o vínculo com o código, até a limpeza diária: sem ele, bastaria apagar
 * e entrar de novo para escapar de um bloqueio ou de uma denúncia que ainda vai chegar.
 */
export async function apagarUsuario(db: D1Database, id: string, now: number): Promise<void> {
  await db.batch([
    ...apagarDoDia(db, id),
    db.prepare('DELETE FROM cadastros WHERE usuario_id = ?').bind(id),
    db.prepare('DELETE FROM usuarios WHERE id = ? AND google_sub LIKE ?').bind(id, `${SEM_CONTA}%`),
    db.prepare('UPDATE usuarios SET apelido = NULL, termos_em = NULL, apagada_em = ?, sessao = sessao + 1 WHERE id = ?').bind(now, id),
  ])
}

/** Versão das sessões que valem para cada pessoa. Quem apagou a conta não aparece. */
export async function versoesDe(db: D1Database, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map()
  const { results } = await db
    .prepare(`SELECT id, sessao FROM usuarios WHERE id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: string; sessao: number }>()
  return new Map(results.map((r) => [r.id, r.sessao]))
}

/** Cancela todas as sessões da pessoa, em qualquer aparelho. */
export async function cancelarSessoes(db: D1Database, id: string): Promise<void> {
  await db.prepare('UPDATE usuarios SET sessao = sessao + 1 WHERE id = ?').bind(id).run()
}

/** Contas sem nome que nenhum bloqueio ou denúncia segura mais, e trocas antigas. */
export async function apagarContasVazias(db: D1Database, now: number): Promise<void> {
  await db
    .prepare(
      `DELETE FROM usuarios WHERE apelido IS NULL AND COALESCE(apagada_em, criado_em) < ?
       AND id NOT IN (SELECT usuario_id FROM bloqueios) AND id NOT IN (SELECT denunciado_id FROM denuncias)`)
    .bind(now - DIA_MS)
    .run()
  await db.prepare('DELETE FROM trocas WHERE criada_em < ?').bind(now - DIA_MS).run()
}

export function getUser(db: D1Database, id: string): Promise<User | null> {
  return db.prepare(`SELECT ${COLUMNS} FROM usuarios WHERE id = ?`).bind(id).first<User>()
}

/** Vale a primeira vez. */
export async function aceitarTermos(db: D1Database, id: string, now: number): Promise<void> {
  await db.prepare('UPDATE usuarios SET termos_em = COALESCE(termos_em, ?) WHERE id = ?').bind(now, id).run()
}

export async function setNick(db: D1Database, id: string, nick: string): Promise<void> {
  await db.prepare('UPDATE usuarios SET apelido = ? WHERE id = ?').bind(nick, id).run()
}
