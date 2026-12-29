import { pick, type Rng } from './draw'
import type { LanguagePack, WordClass } from './lang/types'

export function botPhrase(acronym: string, pack: LanguagePack, rng: Rng): string {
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
