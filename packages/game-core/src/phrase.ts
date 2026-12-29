import { MAX_PHRASE } from './config'
import type { LanguagePack } from './lang/types'
import { clean, hasBlockedTerm, isIgnored, lengthOf, normalize, words } from './text'

export type PhraseError =
  | 'vazia'
  | 'longa'
  | 'bloqueada'
  | 'nao_comeca_com_letra'
  | 'ignoradas_demais'
  | 'iniciais'

export type PhraseCheck = { ok: true; text: string } | { ok: false; reason: PhraseError }

export function checkPhrase(text: string, acronym: string, pack: LanguagePack): PhraseCheck {
  const fail = (reason: PhraseError): PhraseCheck => ({ ok: false, reason })
  const cleaned = clean(text)
  const all = words(cleaned)
  if (all.length === 0) return fail('vazia')
  if (lengthOf(cleaned) > MAX_PHRASE) return fail('longa')
  if (hasBlockedTerm(cleaned, pack)) return fail('bloqueada')

  const counted = all.filter((w) => !isIgnored(w, pack))
  if (counted.some((w) => !/^\p{L}/u.test(w))) return fail('nao_comeca_com_letra')
  if (all.length - counted.length > acronym.length) return fail('ignoradas_demais')

  const initials = counted.map((w) => normalize(w)[0]).join('')
  if (initials !== normalize(acronym)) return fail('iniciais')
  return { ok: true, text: cleaned }
}
