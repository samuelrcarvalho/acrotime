import { describe, expect, test } from 'vitest'
import { botActionAt, botPhrase, botVote, checkNick, checkPhrase, drawAcronym, hasBlockedTerm, isIgnored, normalize } from '../src'
import { ptBR } from '../src/lang/pt-br'
import { seeded } from './helpers'

describe('pacote pt-BR', () => {
  test.each(Object.keys(ptBR.letterWeights))('banco de palavras da letra %s', (letter) => {
    const { s = [], a = [], v = [] } = ptBR.botWords[letter] ?? {}
    const all = [...s, ...a, ...v]
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBeGreaterThanOrEqual(30)
    for (const list of [s, a, v]) expect(list.length).toBeGreaterThanOrEqual(3)
    const wrong = all.filter(
      (w) => normalize(w)[0] !== letter.toLowerCase() || isIgnored(w, ptBR) || hasBlockedTerm(w, ptBR),
    )
    expect(wrong).toEqual([])
  })

  test('moldes de 4 a 8', () => {
    for (let n = 4; n <= 8; n++) {
      const molds = ptBR.botMolds[n] ?? []
      expect(molds.length).toBeGreaterThanOrEqual(2)
      expect(molds.every((m) => m.length === n)).toBe(true)
    }
  })

  test('nomes de robô', () => {
    expect(new Set(ptBR.botNames).size).toBeGreaterThanOrEqual(12)
    expect(ptBR.botNames.filter((n) => !checkNick(n, ptBR).ok)).toEqual([])
  })
})

test('frase de robô é sempre válida', () => {
  const rng = seeded(1)
  for (let n = 4; n <= 8; n++) {
    for (let i = 0; i < 1000; i++) {
      const acronym = drawAcronym(n, ptBR, rng)
      const phrase = botPhrase(acronym, ptBR, rng)
      expect(checkPhrase(phrase, acronym, ptBR), `${acronym}: ${phrase}`).toEqual({ ok: true, text: phrase })
    }
  }
})

test('não repete palavra quando a sigla tem letra dobrada', () => {
  const rng = seeded(2)
  for (let i = 0; i < 1000; i++) {
    const list = botPhrase('XXHH', ptBR, rng).toLowerCase().split(' ')
    expect(new Set(list).size).toBe(4)
  }
})

test('robô nunca vota na própria frase', () => {
  const phrases = [{ id: 'f1', authorId: 'bot' }, { id: 'f2', authorId: 'x' }, { id: 'f3', authorId: 'y' }]
  const rng = seeded(3)
  const seen = new Set(Array.from({ length: 500 }, () => botVote(phrases, 'bot', rng)))
  expect([...seen].sort()).toEqual(['f2', 'f3'])
  expect(botVote([phrases[0]!], 'bot', rng)).toBeNull()
})

test('robô age entre 10% e 90% da fase', () => {
  const rng = seeded(4)
  for (let i = 0; i < 500; i++) {
    const at = botActionAt(1000, 10_000, rng)
    expect(at).toBeGreaterThanOrEqual(2000)
    expect(at).toBeLessThanOrEqual(10_000)
  }
})
