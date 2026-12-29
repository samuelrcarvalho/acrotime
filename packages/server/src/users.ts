import { estaBloqueado } from './moderacao'

export interface User {
  id: string
  nick: string | null
}

const COLUMNS = 'id, apelido AS nick'
/** Marcador que ocupa a coluna do Google em quem entrou sem conta. */
const SEM_CONTA = 'anonimo:'
const DIA_MS = 24 * 60 * 60 * 1000

/** O e-mail arrumado, ou null se está malfeito. Só confere a forma: ninguém confirma que a caixa existe. */
export function lerEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email) ? email : null
}

/** Quem entra só com o nome, com ou sem e-mail. */
export async function createGuest(db: D1Database, nick: string, email: string | null, now: number): Promise<User> {
  const id = crypto.randomUUID()
  await db.batch([
    db.prepare('INSERT INTO usuarios (id, google_sub, apelido, criado_em) VALUES (?, ?, ?, ?)').bind(id, SEM_CONTA + id, nick, now),
    ...(email ? [db.prepare('INSERT INTO cadastros (usuario_id, email, criado_em) VALUES (?, ?, ?)').bind(id, email, now)] : []),
  ])
  return { id, nick }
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
    .prepare('UPDATE usuarios SET google_sub = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM usuarios WHERE google_sub = ?)')
    .bind(googleSub, atual.id, googleSub)
    .run()
  if (ligada.meta.changes > 0) return atual
  const existente = (await bySub(db, googleSub))!
  if (await estaBloqueado(db, atual.id)) {
    await db
      .prepare('INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) SELECT ?, apelido, criado_em, criado_por FROM bloqueios WHERE usuario_id = ? ON CONFLICT DO NOTHING')
      .bind(existente.id, atual.id)
      .run()
  }
  // O código é um UUID, então a troca dentro da conversa guardada não pega outra coisa.
  await db
    .prepare('UPDATE OR IGNORE denuncias SET denunciado_id = ?1, conversa = REPLACE(conversa, ?2, ?1) WHERE denunciado_id = ?2')
    .bind(existente.id, atual.id)
    .run()
  await apagarUsuario(db, atual.id)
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
 * Apaga nome e e-mail. A conta Google bloqueada ou denunciada mantém só o vínculo com o código: sem ele, apagar e
 * entrar de novo desfaria o bloqueio.
 */
export async function apagarUsuario(db: D1Database, id: string): Promise<void> {
  const preso = `google_sub NOT LIKE '${SEM_CONTA}%' AND (id IN (SELECT usuario_id FROM bloqueios) OR id IN (SELECT denunciado_id FROM denuncias))`
  await db.batch([
    db.prepare('DELETE FROM cadastros WHERE usuario_id = ?').bind(id),
    db.prepare(`UPDATE usuarios SET apelido = NULL WHERE id = ? AND ${preso}`).bind(id),
    db.prepare(`DELETE FROM usuarios WHERE id = ? AND NOT (${preso})`).bind(id),
  ])
}

/** Contas sem nome que nenhum bloqueio ou denúncia segura mais. */
export async function apagarContasVazias(db: D1Database, now: number): Promise<void> {
  await db
    .prepare(
      `DELETE FROM usuarios WHERE apelido IS NULL AND criado_em < ?
       AND id NOT IN (SELECT usuario_id FROM bloqueios) AND id NOT IN (SELECT denunciado_id FROM denuncias)`)
    .bind(now - DIA_MS)
    .run()
}

export function getUser(db: D1Database, id: string): Promise<User | null> {
  return db.prepare(`SELECT ${COLUMNS} FROM usuarios WHERE id = ?`).bind(id).first<User>()
}

export async function setNick(db: D1Database, id: string, nick: string): Promise<void> {
  await db.prepare('UPDATE usuarios SET apelido = ? WHERE id = ?').bind(nick, id).run()
}
