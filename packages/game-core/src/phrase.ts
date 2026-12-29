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

/** As palavras fecham a sigla, na ordem? Palavrinha pode valer letra ou ser pulada, o que ajudar. */
function fits(all: string[], letters: string, pack: LanguagePack): boolean {
  // Quantas letras já podem estar fechadas depois de cada palavra.
  let closed = new Set([0])
  for (const word of all) {
    const next = new Set<number>(isIgnored(word, pack) ? closed : [])
    for (const n of closed) if (letters[n] === normalize(word)[0]) next.add(n + 1)
    closed = next
  }
  return closed.has(letters.length)
}

export function checkPhrase(text: string, acronym: string, pack: LanguagePack): PhraseCheck {
  const fail = (reason: PhraseError): PhraseCheck => ({ ok: false, reason })
  const cleaned = clean(text)
  const all = words(cleaned)
  if (all.length === 0) return fail('vazia')
  if (lengthOf(cleaned) > MAX_PHRASE) return fail('longa')
  if (hasBlockedTerm(cleaned, pack)) return fail('bloqueada')

  if (all.some((w) => !/^\p{L}/u.test(w))) return fail('nao_comeca_com_letra')
  if (!fits(all, normalize(acronym), pack)) return fail('iniciais')
  if (all.length - acronym.length > acronym.length) return fail('ignoradas_demais')
  return { ok: true, text: cleaned }
}
