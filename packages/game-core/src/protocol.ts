import type { ChatError } from './chat'
import { MAX_MESSAGE } from './config'
import type { PhraseError } from './phrase'
import type { PhaseName } from './types'

/** Contrato entre a sala e qualquer cliente (web hoje, Android e iOS depois). */
export type ClientMsg =
  | { tipo: 'enviar_frase'; texto: string }
  | { tipo: 'votar'; fraseId: string }
  | { tipo: 'conversar'; texto: string }
  | { tipo: 'denunciar'; jogadorId: string; motivo: MotivoDenuncia }

export const MOTIVOS_DENUNCIA = ['ofensa', 'sexual', 'dados', 'spam', 'outro'] as const
export type MotivoDenuncia = (typeof MOTIVOS_DENUNCIA)[number]

export interface JogadorPublico {
  id: string
  apelido: string
  robo: boolean
  conectado: boolean
  pontos: number
}

export interface FraseResultado {
  id: string
  autorId: string
  texto: string
  votos: number
  anulada: boolean
  maisVotada: boolean
  maisRapida: boolean
  pontos: number
}

/** A mais votada da partida entre as escritas por pessoas. */
export interface FraseDaPartida {
  autorId: string
  apelido: string
  texto: string
  sigla: string
  tema: string
}

export interface FraseAnonima {
  id: string
  texto: string
}

export interface MensagemConversa {
  id: string
  autorId: string
  /** Vai junto porque o autor pode já ter saído da sala. */
  apelido: string
  texto: string
}

export interface PublicState {
  fase: PhaseName
  rodada: number
  totalRodadas: number
  terminaEm: number
  sigla: string
  tema: string
  /** Nome do universo do tema; null em tema do dia a dia. */
  universo: string | null
  jogadores: JogadorPublico[]
  podeEscrever: boolean
  suaFrase: string | null
  seuVoto: string | null
  /** Só em 'votacao'. */
  frases: FraseAnonima[]
  suaFraseId: string | null
  /** Só em 'resultado'. */
  resultado: FraseResultado[]
  /** Só em 'podio'. */
  campeoes: string[]
  melhorFrase: FraseDaPartida | null
}

export type ErrorCode = 'mensagem_invalida' | 'fora_de_fase' | 'ja_enviou' | 'nao_pode_escrever' | 'voto_invalido' | 'muitas_mensagens' | 'denuncia_invalida' | 'denuncia_falhou'

export type ServerMsg =
  | { tipo: 'estado'; agora: number; voceId: string; estado: PublicState }
  /** Repetida na mesma fase quando o término é antecipado. */
  | { tipo: 'fase'; agora: number; fase: PhaseName; rodada: number; terminaEm: number; sigla: string; tema: string; universo: string | null }
  | { tipo: 'frase_aceita'; texto: string }
  | { tipo: 'frase_recusada'; motivo: PhraseError }
  | { tipo: 'voto_aceito'; fraseId: string }
  | { tipo: 'progresso'; feitos: number; total: number }
  | { tipo: 'votacao'; frases: FraseAnonima[]; suaFraseId: string | null }
  | { tipo: 'resultado'; frases: FraseResultado[]; jogadores: JogadorPublico[] }
  | { tipo: 'podio'; campeoes: string[]; melhorFrase: FraseDaPartida | null; jogadores: JogadorPublico[] }
  | { tipo: 'jogadores'; jogadores: JogadorPublico[] }
  | { tipo: 'retomada'; agora: number; terminaEm: number }
  /** Uma mensagem nova ou, logo depois de 'estado', as últimas de antes da entrada (anteriores). */
  | { tipo: 'conversa'; mensagens: MensagemConversa[]; anteriores?: true }
  | { tipo: 'conversa_recusada'; motivo: ChatError | 'pausa' | 'muitas' }
  | { tipo: 'denuncia_recebida'; jogadorId: string }
  | { tipo: 'erro'; codigo: ErrorCode }

/** null para qualquer coisa que não seja uma mensagem conhecida e bem formada. */
export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return null
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const { tipo, texto, fraseId, jogadorId, motivo } = data as Record<string, unknown>
  if (tipo === 'enviar_frase' && typeof texto === 'string') return { tipo, texto }
  if (tipo === 'conversar' && typeof texto === 'string') return { tipo, texto }
  if (tipo === 'denunciar' && typeof jogadorId === 'string') {
    const conhecido = MOTIVOS_DENUNCIA.find((m) => m === motivo)
    return conhecido ? { tipo, jogadorId, motivo: conhecido } : null
  }
  if (tipo === 'votar' && typeof fraseId === 'string') return { tipo, fraseId }
  return null
}
