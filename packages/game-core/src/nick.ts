import { MAX_NICK, MIN_NICK } from './config'
import type { LanguagePack } from './lang/types'
import { clean, hasBlockedTerm, lengthOf } from './text'

export type NickError = 'tamanho' | 'bloqueado'
export type NickCheck = { ok: true; nick: string } | { ok: false; reason: NickError }

export function checkNick(raw: string, pack: LanguagePack): NickCheck {
  const nick = clean(raw)
  const length = lengthOf(nick)
  if (length < MIN_NICK || length > MAX_NICK) return { ok: false, reason: 'tamanho' }
  if (hasBlockedTerm(nick, pack)) return { ok: false, reason: 'bloqueado' }
  return { ok: true, nick }
}
