import type { Rng } from './draw'
import type { LanguagePack } from './lang/types'
import type { ServerMsg } from './protocol'
import type { Phrase, PhraseResult } from './score'

/** 'sorteio' não existe mais: só aparece em sala que já estava aberta na versão anterior. */
export type PhaseName = 'sorteio' | 'escrita' | 'votacao' | 'resultado' | 'podio'

export interface Player {
  id: string
  nick: string
  isBot: boolean
  /** null = conectado; robô é sempre null. */
  disconnectedAt: number | null
  /** Primeira rodada em que pode escrever. */
  writesFromRound: number
  idleRounds: number
  score: number
  votesReceived: number
  roundsWon: number
  /** O que a pessoa escreveu não vira frase da partida. */
  blocked?: true
}

export interface BestPhrase {
  authorId: string
  /** Vai junto porque o autor pode sair antes do pódio. */
  nick: string
  text: string
  acronym: string
  theme: string
  votes: number
  points: number
}

/** Estado completo da partida. Só dados serializáveis em JSON. */
export interface MatchState {
  round: number
  phase: PhaseName
  phaseEndsAt: number
  /** Fim normal da fase, sem o encerramento antecipado. */
  fullEndsAt: number
  acronym: string
  theme: string
  /** Nome do universo do tema; null em tema do dia a dia. */
  universe: string | null
  usedThemes: string[]
  /** Siglas recentes, desta partida e da anterior. Ausente em sala da versão anterior. */
  usedAcronyms?: string[]
  players: Player[]
  submissions: Record<string, { text: string; at: number }>
  /** Já embaralhadas; os ids não revelam o autor. */
  phrases: Phrase[]
  /** As da rodada anterior, para uma denúncia feita logo depois do resultado. */
  previousPhrases?: Phrase[]
  votes: Record<string, string>
  /** Horário em que cada robô age na fase atual. */
  botPlan: Record<string, number>
  results: PhraseResult[]
  champions: string[]
  /** Frase de gente mais votada até agora. Ausente em sala da versão anterior. */
  best?: BestPhrase | null
  paused: { at: number; remainingMs: number } | null
}

export type GameEvent =
  | { type: 'join'; playerId: string; nick: string }
  | { type: 'disconnect'; playerId: string }
  /** Bloqueio pela administração. */
  | { type: 'block'; playerId: string }
  | { type: 'submit'; playerId: string; text: string }
  | { type: 'vote'; playerId: string; phraseId: string }
  | { type: 'tick' }

export interface Ctx {
  now: number
  rng: Rng
  pack: LanguagePack
  /** Sala temática: id do universo. Ausente na sala geral. */
  universeId?: string | null
}

export type Effect =
  | { type: 'send'; to: 'all' | string; msg: ServerMsg }
  | { type: 'kick'; playerId: string; reason: 'inativo' }
