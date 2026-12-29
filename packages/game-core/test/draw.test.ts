import { expect, test } from 'vitest'
import { drawAcronym, drawTheme, shuffle } from '../src'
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
  for (let i = 0; i < 7; i++) used.push(drawTheme(used, ptBR, rng))
  expect(new Set(used).size).toBe(7)
})

test('se todos os temas já saíram, ainda devolve um', () => {
  expect(ptBR.themes).toContain(drawTheme(ptBR.themes, ptBR, seeded(4)))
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
