import type { MensagemConversa, MotivoDenuncia } from '@acrotime/game-core'

const DIAS_GUARDADAS = 90
const DIA_MS = 24 * 60 * 60 * 1000

export interface NovaDenuncia {
  sala: string
  denuncianteId: string
  denunciadoId: string
  apelido: string
  motivo: MotivoDenuncia
  conversa: MensagemConversa[]
}

/** Repetir uma denúncia ainda aberta não cria outra. */
export async function guardarDenuncia(db: D1Database, d: NovaDenuncia, agora: number): Promise<void> {
  // A pessoa pode ter passado para a conta Google dela depois de escrever.
  const troca = await db.prepare('SELECT novo_id AS id FROM trocas WHERE antigo_id = ?').bind(d.denunciadoId).first<{ id: string }>()
  const alvo = troca?.id ?? d.denunciadoId
  const conversa = d.conversa.map((m) => (m.autorId === d.denunciadoId ? { ...m, autorId: alvo } : m))
  await db
    .prepare(
      `INSERT INTO denuncias (id, criada_em, sala, denunciante_id, denunciado_id, denunciado_apelido, motivo, conversa)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
    .bind(crypto.randomUUID(), agora, d.sala, d.denuncianteId, alvo, d.apelido, d.motivo, JSON.stringify(conversa))
    .run()
}

export async function apagarDenunciasAntigas(db: D1Database, agora: number): Promise<void> {
  await db.prepare('DELETE FROM denuncias WHERE criada_em < ?').bind(agora - DIAS_GUARDADAS * DIA_MS).run()
}

/** As abertas, da mais antiga para a mais nova. Quem denunciou não é mostrado. */
export async function denunciasAbertas(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT id, criada_em AS criadaEm, sala, denunciado_id AS denunciadoId, denunciado_apelido AS apelido, motivo, conversa
       FROM denuncias WHERE resolvida_em IS NULL ORDER BY criada_em LIMIT 100`)
    .all<{ id: string; criadaEm: number; sala: string; denunciadoId: string; apelido: string; motivo: string; conversa: string }>()
  return results.map((d) => ({ ...d, conversa: JSON.parse(d.conversa) as MensagemConversa[] }))
}

export async function bloqueados(db: D1Database) {
  const { results } = await db
    .prepare('SELECT usuario_id AS usuarioId, apelido, criado_em AS criadoEm FROM bloqueios ORDER BY criado_em DESC LIMIT 200')
    .all<{ usuarioId: string; apelido: string; criadoEm: number }>()
  return results
}

export async function estaBloqueado(db: D1Database, usuarioId: string): Promise<boolean> {
  return (await db.prepare('SELECT 1 FROM bloqueios WHERE usuario_id = ?').bind(usuarioId).first()) !== null
}

/** Quais destas pessoas estão bloqueadas. */
export async function quaisBloqueados(db: D1Database, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return []
  const { results } = await db
    .prepare(`SELECT usuario_id AS id FROM bloqueios WHERE usuario_id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: string }>()
  return results.map((r) => r.id)
}

/** Devolve quem foi denunciado, ou null se a denúncia não está mais aberta. */
export async function arquivar(db: D1Database, id: string, email: string, agora: number): Promise<string | null> {
  const linha = await db
    .prepare('UPDATE denuncias SET resolvida_em = ?, resolvida_por = ? WHERE id = ? AND resolvida_em IS NULL RETURNING denunciado_id AS alvo')
    .bind(agora, email, id)
    .first<{ alvo: string }>()
  return linha?.alvo ?? null
}

/** Bloqueia a pessoa da denúncia e resolve todas as que existem contra ela. */
export async function bloquear(db: D1Database, id: string, email: string, agora: number): Promise<string | null> {
  const d = await db
    .prepare('SELECT denunciado_id AS alvo, denunciado_apelido AS apelido FROM denuncias WHERE id = ? AND resolvida_em IS NULL')
    .bind(id)
    .first<{ alvo: string; apelido: string }>()
  if (!d) return null
  await db.batch([
    db.prepare('INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(d.alvo, d.apelido, agora, email),
    db.prepare('UPDATE denuncias SET resolvida_em = ?, resolvida_por = ? WHERE denunciado_id = ? AND resolvida_em IS NULL').bind(agora, email, d.alvo),
  ])
  return d.alvo
}

/** Bloqueia quem escreveu uma frase do dia. */
export async function bloquearAutor(db: D1Database, usuarioId: string, email: string, agora: number): Promise<void> {
  await db.prepare(`INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por)
    SELECT id, COALESCE(apelido, ''), ?, ? FROM usuarios WHERE id = ? ON CONFLICT DO NOTHING`).bind(agora, email, usuarioId).run()
}

export async function desbloquear(db: D1Database, usuarioId: string): Promise<void> {
  await db.prepare('DELETE FROM bloqueios WHERE usuario_id = ?').bind(usuarioId).run()
}
