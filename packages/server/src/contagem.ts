import { humanIds, type MatchState } from '@acrotime/game-core'

export interface Movimento {
  dia: string
  partidas: number
  acompanhadas: number
  entreAmigos: number
}

const DIAS = 14
export const DIA_MS = 24 * 3_600_000

/** Dia no horário de Brasília. */
export const diaDe = (agora: number) => new Date(agora - 3 * 3_600_000).toISOString().slice(0, 10)

/** Uma partida chegou ao fim. Guarda só números: nada sobre quem jogou. */
export async function contarPartida(db: D1Database, partida: MatchState, amigos: boolean, agora: number): Promise<void> {
  const presentes = new Set(partida.players.filter((p) => p.disconnectedAt === null).map((p) => p.id))
  const acompanhada = humanIds(partida).filter((id) => presentes.has(id)).length >= 2
  await db.prepare(
    `INSERT INTO contagem (dia, partidas, acompanhadas, entre_amigos) VALUES (?1, 1, ?2, ?3)
     ON CONFLICT (dia) DO UPDATE SET partidas = partidas + 1, acompanhadas = acompanhadas + ?2, entre_amigos = entre_amigos + ?3`)
    .bind(diaDe(agora), acompanhada ? 1 : 0, acompanhada && amigos ? 1 : 0).run()
}

export const lerMovimento = async (db: D1Database): Promise<Movimento[]> =>
  (await db.prepare('SELECT dia, partidas, acompanhadas, entre_amigos AS entreAmigos FROM contagem ORDER BY dia DESC LIMIT ?').bind(DIAS).all<Movimento>()).results
