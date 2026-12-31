import { describe, expect, test } from 'vitest'
import { drawAcronym, drawTheme, hasBlockedTerm, shuffle } from '../src'
import { ptBR } from '../src/lang/pt-br'
import { seeded } from './helpers'

test('sigla respeita tamanho e letras', () => {
  const rng = seeded(1)
  for (let i = 0; i < 2000; i++) {
    const length = 4 + (i % 5)
    const acronym = drawAcronym(length, ptBR, rng)
    expect(acronym).toHaveLength(length)
    for (const l of acronym) {
      expect(ptBR.letterWeights).toHaveProperty(l)
      expect([...acronym].filter((x) => x === l).length).toBeLessThanOrEqual(2)
    }
  }
})

test('K, W e Y nunca saem', () => {
  expect(Object.keys(ptBR.letterWeights).sort().join('')).toBe('ABCDEFGHIJLMNOPQRSTUVXZ')
})

test('letras raras saem menos', () => {
  const rng = seeded(2)
  const count: Record<string, number> = {}
  for (let i = 0; i < 5000; i++) for (const l of drawAcronym(6, ptBR, rng)) count[l] = (count[l] ?? 0) + 1
  const mostRare = Math.max(...['X', 'Z', 'Q', 'H', 'U'].map((l) => count[l] ?? 0))
  const leastCommon = Math.min(...['C', 'P', 'A', 'M', 'S'].map((l) => count[l] ?? 0))
  expect(mostRare).toBeLessThan(leastCommon)
})

test('tema não repete enquanto houver tema novo', () => {
  const rng = seeded(3)
  const used: string[] = []
  for (let i = 0; i < 7; i++) used.push(drawTheme(used, ptBR, rng).text)
  expect(new Set(used).size).toBe(7)
})

test('se todos os temas já saíram, ainda devolve um', () => {
  const all = [...ptBR.themes, ...ptBR.universes.flatMap((u) => u.themes)]
  expect(all).toContain(drawTheme(all, ptBR, seeded(4)).text)
  const [u] = ptBR.universes
  expect(u!.themes).toContain(drawTheme(all, ptBR, seeded(4), u!.id).text)
})

test('pacote pt-BR tem temas', () => {
  expect(ptBR.themes.length).toBeGreaterThanOrEqual(50)
  expect(new Set(ptBR.themes).size).toBe(ptBR.themes.length)
  expect(ptBR.themes.every((t) => t.trim() !== '')).toBe(true)
})

test('shuffle mantém os elementos, muda a ordem e não altera a entrada', () => {
  const input = Array.from({ length: 20 }, (_, i) => i)
  const out = shuffle(input, seeded(5))
  expect(input).toEqual(Array.from({ length: 20 }, (_, i) => i))
  expect(out).not.toEqual(input)
  expect([...out].sort((a, b) => a - b)).toEqual(input)
})

describe('universos', () => {
  const universeOf = (text: string) => ptBR.universes.find((u) => u.themes.includes(text)) ?? null

  test('sala temática só sorteia temas do próprio universo, sem repetir', () => {
    for (const u of ptBR.universes) {
      const rng = seeded(5)
      const used: string[] = []
      for (let i = 0; i < 25; i++) {
        const { text, universe } = drawTheme(used, ptBR, rng, u.id)
        expect(u.themes).toContain(text)
        expect(universe).toBe(u.name)
        used.push(text)
      }
      expect(new Set(used).size).toBe(25)
    }
  })

  test('sala geral mistura temas comuns e de todos os universos, meio a meio', () => {
    const rng = seeded(6)
    const drawn = Array.from({ length: 2000 }, () => drawTheme([], ptBR, rng))
    for (const d of drawn) expect(d.universe).toBe(universeOf(d.text)?.name ?? null)
    const common = drawn.filter((d) => d.universe === null).length
    expect(common).toBeGreaterThan(850)
    expect(common).toBeLessThan(1150)
    expect(new Set(drawn.map((d) => d.universe)).size).toBe(ptBR.universes.length + 1)
  })

  test('na sala geral, um universo não volta enquanto houver outro sem usar', () => {
    const rng = seeded(7)
    const used: string[] = []
    const seen: string[] = []
    while (seen.length < ptBR.universes.length) {
      const d = drawTheme(used, ptBR, rng)
      used.push(d.text)
      if (d.universe) seen.push(d.universe)
    }
    expect(new Set(seen).size).toBe(ptBR.universes.length)
  })

  test('conteúdo: 25 temas ou mais por universo, nenhum repetido, nada bloqueado', () => {
    const all = [...ptBR.themes, ...ptBR.universes.flatMap((u) => u.themes)]
    expect(new Set(all.map((t) => t.toLowerCase())).size).toBe(all.length)
    expect(new Set(ptBR.universes.map((u) => u.id)).size).toBe(ptBR.universes.length)
    for (const u of ptBR.universes) {
      expect(u.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
      expect(u.id).not.toBe('geral')
      expect(u.themes.length).toBeGreaterThanOrEqual(25)
    }
    for (const t of all) {
      expect(t).toBe(t.trim())
      expect(t.length).toBeLessThanOrEqual(56)
      expect(hasBlockedTerm(t, ptBR)).toBe(false)
    }
  })
})

test('salas de assunto que vêm com o jogo', () => {
  expect(ptBR.universes.map((u) => u.name)).toEqual([
    'Escola de magia', 'Super-heróis', 'Futebol', 'Mundo Cristão', 'Tecnologia', 'Corrupção', 'Odontologia',
    'Cinema', 'Música', 'Animais', 'Gastronomia', 'Viagens',
  ])
})

test('nenhum tema ou universo usa marca ou personagem de terceiros', () => {
  const all = ptBR.universes.flatMap((u) => [u.id, u.name, ...u.themes]).concat(ptBR.themes).join('\n')
  expect(all).not.toMatch(/harry|potter|hogwarts|quadribol|voldemort|dumbledore|hagrid|snape|dobby|weasley|rony|murta|trouxa|grifin|ojesed|berrador|profeta di|beco diagonal|seletor|feijãozinho|homem-aranha|sentido aranha|tia may|tio ben|venom|octopus|duende verde|mary jane|copa do mundo|fifa/i)
})
