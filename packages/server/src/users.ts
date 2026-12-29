export interface User {
  id: string
  nick: string | null
}

const COLUMNS = 'id, apelido AS nick'

/** Quem entra só com o nome. A coluna do Google guarda um marcador único no lugar da conta. */
export async function createGuest(db: D1Database, nick: string, now: number): Promise<User> {
  const id = crypto.randomUUID()
  await db
    .prepare('INSERT INTO usuarios (id, google_sub, apelido, criado_em) VALUES (?, ?, ?, ?)')
    .bind(id, `anonimo:${id}`, nick, now)
    .run()
  return { id, nick }
}

export async function findOrCreateUser(db: D1Database, googleSub: string, now: number): Promise<User> {
  await db
    .prepare('INSERT INTO usuarios (id, google_sub, criado_em) VALUES (?, ?, ?) ON CONFLICT (google_sub) DO NOTHING')
    .bind(crypto.randomUUID(), googleSub, now)
    .run()
  const user = await db.prepare(`SELECT ${COLUMNS} FROM usuarios WHERE google_sub = ?`).bind(googleSub).first<User>()
  return user!
}

export function getUser(db: D1Database, id: string): Promise<User | null> {
  return db.prepare(`SELECT ${COLUMNS} FROM usuarios WHERE id = ?`).bind(id).first<User>()
}

export async function setNick(db: D1Database, id: string, nick: string): Promise<void> {
  await db.prepare('UPDATE usuarios SET apelido = ? WHERE id = ?').bind(nick, id).run()
}
