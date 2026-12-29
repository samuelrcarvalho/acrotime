import { describe, expect, test } from 'vitest'
import { botAcronym, botActionAt, botPhrase, botVote, checkNick, checkPhrase, drawAcronym, hasBlockedTerm, isIgnored, normalize } from '../src'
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

describe('frases prontas', () => {
  const { heads, tails } = ptBR.botPhrases
  const all = [...Object.entries(heads), ...Object.entries(tails)]

  test.each(all)('%s: quatro frases diferentes que fecham a sigla', (acronym, phrases) => {
    expect(new Set(phrases).size).toBe(4)
    for (const p of phrases) expect(checkPhrase(p, acronym, ptBR), p).toMatchObject({ ok: true })
    for (const l of acronym) expect(ptBR.letterWeights).toHaveProperty(l)
  })

  test('nenhuma se repete em outra sigla, e há siglas de sobra', () => {
    const phrases = all.flatMap(([, list]) => list)
    expect(new Set(phrases).size).toBe(phrases.length)
    expect(Object.keys(heads).length).toBeGreaterThanOrEqual(40)
    for (const n of [2, 4]) expect(Object.keys(tails).filter((t) => t.length === n).length).toBeGreaterThanOrEqual(10)
  })

  test('sigla sorteada tem três frases diferentes, sem começo repetido', () => {
    const rng = seeded(8)
    for (const n of [4, 6, 8]) {
      for (let i = 0; i < 300; i++) {
        const acronym = botAcronym(n, ptBR, rng)
        expect(acronym).toHaveLength(n)
        for (const l of acronym) expect(acronym.split(l).length).toBeLessThanOrEqual(3)
        const taken: string[] = []
        for (let b = 0; b < 3; b++) taken.push(botPhrase(acronym, ptBR, rng, taken))
        expect(new Set(taken.map((t) => t.split(' ').slice(0, 4).join(' '))).size, taken.join(' / ')).toBe(3)
        for (const t of taken) expect(checkPhrase(t, acronym, ptBR), `${acronym}: ${t}`).toEqual({ ok: true, text: t })
      }
    }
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
