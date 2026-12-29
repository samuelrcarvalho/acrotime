export const MAX_PHRASE = 120
export const MAX_CHAT = 120
/** Mensagens da conversa que quem entra ainda vê. */
export const CHAT_HISTORY = 30
export const MIN_NICK = 3
export const MAX_NICK = 16

export const TOTAL_ROUNDS = 7
/** Por rodada, da 1ª à 7ª. */
export const ACRONYM_LENGTHS = [4, 4, 5, 5, 6, 7, 8] as const
export const WRITE_MS = [45_000, 45_000, 50_000, 50_000, 60_000, 70_000, 80_000] as const
export const DRAW_MS = 3_000
export const VOTE_MS = 20_000
export const RESULT_MS = 7_000
export const PODIUM_MS = 15_000
/** Quanto a fase ainda dura depois que todos já agiram. */
export const EARLY_END_MS = 3_000
export const MIN_PLAYERS = 4
export const MAX_HUMANS = 8
/** Quanto tempo o lugar de quem caiu fica guardado. */
export const GRACE_MS = 60_000
export const MAX_IDLE_ROUNDS = 2
export const MAX_MESSAGE = 2_000
