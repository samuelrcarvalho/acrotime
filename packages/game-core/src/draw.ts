import type { LanguagePack } from './lang/types'

/** Número em [0, 1). Quem chama decide de onde vem o acaso. */
export type Rng = () => number

export function pick<T>(items: readonly T[], rng: Rng): T {
  if (items.length === 0) throw new Error('pick: lista vazia')
  return items[Math.floor(rng() * items.length)]!
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

export function drawAcronym(length: number, pack: LanguagePack, rng: Rng): string {
  let acronym = ''
  while (acronym.length < length) {
    const options = Object.entries(pack.letterWeights).filter(([l]) => acronym.split(l).length <= 2)
    const total = options.reduce((sum, [, w]) => sum + w, 0)
    let r = rng() * total
    acronym += (options.find(([, w]) => (r -= w) < 0) ?? options[0]!)[0]
  }
  return acronym
}

export function drawTheme(used: string[], pack: LanguagePack, rng: Rng): string {
  const fresh = pack.themes.filter((t) => !used.includes(t))
  return pick(fresh.length > 0 ? fresh : pack.themes, rng)
}
