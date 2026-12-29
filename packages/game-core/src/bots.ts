import { pick, type Rng } from './draw'
import type { LanguagePack, WordClass } from './lang/types'

/** Os começos de sigla são sempre deste tamanho. */
const HEAD = 4

/** Sigla para a qual há frases prontas. Evita as usadas há pouco, inclusive com outro final. */
export function botAcronym(length: number, pack: LanguagePack, rng: Rng, used: string[] = []): string {
  const { heads, tails } = pack.botPhrases
  const recent = (h: string) => used.some((u) => u.startsWith(h))
  const all = Object.keys(heads)
  const head = pick(all.some((h) => !recent(h)) ? all.filter((h) => !recent(h)) : all, rng)
  if (length === HEAD) return head
  const fits = (s: string) => [...s].every((l) => s.split(l).length <= 3)
  const options = Object.keys(tails).map((t) => head + t).filter((s) => s.length === length && fits(s))
  return pick(options, rng)
}

/** Frase pronta diferente das já escritas nesta rodada. Sem frase pronta para a sigla, junta palavras soltas. */
export function botPhrase(acronym: string, pack: LanguagePack, rng: Rng, taken: string[] = []): string {
  const heads = pack.botPhrases.heads[acronym.slice(0, HEAD)]
  const tails = acronym.length === HEAD ? [''] : pack.botPhrases.tails[acronym.slice(HEAD)]
  if (!heads || !tails) return looseWords(acronym, pack, rng)
  const fresh = (list: string[]) => {
    const unseen = list.filter((p) => !taken.some((t) => t.includes(p)))
    return pick(unseen.length > 0 ? unseen : list, rng)
  }
  return `${fresh(heads)} ${fresh(tails)}`.trim()
}

function looseWords(acronym: string, pack: LanguagePack, rng: Rng): string {
  const mold: WordClass[] = pick(pack.botMolds[acronym.length] ?? [], rng)
  const used: string[] = []
  mold.forEach((wordClass, i) => {
    const options = pack.botWords[acronym[i]!]![wordClass]
    used.push(pick(options.filter((w) => !used.includes(w)), rng))
  })
  const phrase = used.join(' ')
  return phrase[0]!.toUpperCase() + phrase.slice(1)
}

/** Horário em que o robô age: longe do começo e do fim da fase. */
export function botActionAt(startsAt: number, durationMs: number, rng: Rng): number {
  return Math.round(startsAt + durationMs * (0.1 + 0.8 * rng()))
}

export function botVote(phrases: { id: string; authorId: string }[], botId: string, rng: Rng): string | null {
  const options = phrases.filter((p) => p.authorId !== botId)
  return options.length > 0 ? pick(options, rng).id : null
}
