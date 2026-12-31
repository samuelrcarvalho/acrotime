import { TOTAL_ROUNDS } from './config'
import type { FraseAnonima, FraseDaPartida, FraseResultado, JogadorPublico, PublicState } from './protocol'
import type { PhraseResult } from './score'
import type { MatchState, Player } from './types'

export const toJogador = (p: Player): JogadorPublico => ({
  id: p.id,
  apelido: p.nick,
  robo: p.isBot,
  conectado: p.disconnectedAt === null,
  pontos: p.score,
})

export const toResultado = (r: PhraseResult): FraseResultado => ({
  id: r.phraseId,
  autorId: r.authorId,
  texto: r.text,
  votos: r.votes,
  anulada: r.annulled,
  maisVotada: r.mostVoted,
  maisRapida: r.fastest,
  pontos: r.points,
})

export const toMelhorFrase = ({ best }: MatchState): FraseDaPartida | null =>
  best ? { autorId: best.authorId, apelido: best.nick, texto: best.text, sigla: best.acronym, tema: best.theme } : null

/** Frases sem nada que indique o autor. */
export const anonymous = (s: MatchState): FraseAnonima[] => s.phrases.map((p) => ({ id: p.id, texto: p.text }))

export const ownPhraseId = (s: MatchState, playerId: string): string | null =>
  s.phrases.find((p) => p.authorId === playerId)?.id ?? null

/** Tudo que um jogador pode ver agora, e nada além disso. */
export function publicState(s: MatchState, playerId: string): PublicState {
  const me = s.players.find((p) => p.id === playerId)
  const voting = s.phase === 'votacao'
  return {
    fase: s.phase,
    rodada: s.round,
    totalRodadas: TOTAL_ROUNDS,
    terminaEm: s.phaseEndsAt,
    sigla: s.acronym,
    tema: s.theme,
    universo: s.universe ?? null,
    jogadores: s.players.map(toJogador),
    podeEscrever: (s.phase === 'sorteio' || s.phase === 'escrita') && me !== undefined && s.round >= me.writesFromRound,
    suaFrase: s.submissions[playerId]?.text ?? null,
    seuVoto: s.votes[playerId] ?? null,
    frases: voting ? anonymous(s) : [],
    suaFraseId: voting ? ownPhraseId(s, playerId) : null,
    resultado: s.phase === 'resultado' ? s.results.map(toResultado) : [],
    campeoes: s.phase === 'podio' ? s.champions : [],
    melhorFrase: s.phase === 'podio' ? toMelhorFrase(s) : null,
  }
}
