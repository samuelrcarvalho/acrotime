import { MAX_CHAT } from './config'
import type { LanguagePack } from './lang/types'
import { clean, hasBlockedTerm, lengthOf } from './text'

export type ChatError = 'vazia' | 'longa' | 'bloqueada'
export type ChatCheck = { ok: true; text: string } | { ok: false; reason: ChatError }

export function checkChat(raw: string, pack: LanguagePack): ChatCheck {
  const text = clean(raw)
  if (text === '') return { ok: false, reason: 'vazia' }
  if (lengthOf(text) > MAX_CHAT) return { ok: false, reason: 'longa' }
  if (hasBlockedTerm(text, pack)) return { ok: false, reason: 'bloqueada' }
  return { ok: true, text }
}
