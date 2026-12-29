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

export interface Theme {
  text: string
  /** Nome do universo; null em tema do dia a dia. */
  universe: string | null
}

/** Com universeId, só temas dele. Sem, metade das vezes sai um tema do dia a dia e metade um de universo. */
export function drawTheme(used: string[], pack: LanguagePack, rng: Rng, universeId: string | null = null): Theme {
  const isNew = (t: string) => !used.includes(t)
  const from = (themes: string[]) => pick(themes.some(isNew) ? themes.filter(isNew) : themes, rng)
  let universe = pack.universes.find((u) => u.id === universeId)
  if (!universe && pack.universes.length > 0 && rng() < 0.5) {
    const unseen = pack.universes.filter((u) => u.themes.every(isNew))
    universe = pick(unseen.length > 0 ? unseen : pack.universes, rng)
  }
  return universe ? { text: from(universe.themes), universe: universe.name } : { text: from(pack.themes), universe: null }
}
