import { describe, expect, test } from 'vitest'
import { champions, scoreRound, type Phrase, type PhraseResult } from '../src'

const p = (a: string, at: number): Phrase => ({ id: 'f' + a, authorId: a, text: a, at })
const five = [p('A', 30), p('B', 10), p('C', 40), p('D', 5), p('E', 20)]
const pts = (r: PhraseResult[]) => Object.fromEntries(r.map((x) => [x.authorId, x.points]))

describe('scoreRound', () => {
  test('votos, mais votada e rapidez; quem não votou é anulado', () => {
    const r = scoreRound(five, { A: 'fB', B: 'fA', C: 'fA', E: 'fD' })
    expect(pts(r)).toEqual({ A: 40, B: 15, C: 0, D: 0, E: 0 })
    expect(r.find((x) => x.authorId === 'D')).toMatchObject({ votes: 1, annulled: true, fastest: false })
  })
  test('frase anulada não tira o bônus de outra', () => {
    const r = scoreRound(five, { A: 'fD', B: 'fD', C: 'fA', E: 'fD' })
    expect(pts(r)).toEqual({ A: 35, B: 0, C: 0, D: 0, E: 0 })
  })
  test('só frase anulada recebeu voto: ninguém ganha bônus', () => {
    const r = scoreRound(five, { A: 'fD', B: 'fD', C: 'fD', E: 'fD' })
    expect(Object.values(pts(r))).toEqual([0, 0, 0, 0, 0])
    expect(r.some((x) => x.mostVoted || x.fastest)).toBe(false)
  })
  test('empate: todas as mais votadas ganham +20', () => {
    expect(pts(scoreRound([p('A', 1), p('B', 2)], { A: 'fB', B: 'fA' }))).toEqual({ A: 35, B: 30 })
  })
  test('ninguém votou: zero para todos', () =>
    expect(Object.values(pts(scoreRound(five, {})))).toEqual([0, 0, 0, 0, 0]))
  test('frase única vale 10, sem voto nem bônus', () =>
    expect(scoreRound([p('A', 1)], {})[0]).toMatchObject({
      points: 10, votes: 0, annulled: false, mostVoted: false, fastest: false,
    }))
  test('voto de quem não escreveu conta', () => {
    expect(pts(scoreRound([p('A', 1), p('B', 2)], { A: 'fB', B: 'fA', Z: 'fB' }))).toEqual({ A: 15, B: 40 })
  })
  test('voto na própria ou em frase inexistente é ignorado e não livra da anulação', () => {
    const r = scoreRound([p('A', 1), p('B', 2), p('C', 3)], { A: 'fA', B: 'nada', C: 'fA' })
    expect(r.map((x) => [x.votes, x.annulled])).toEqual([[1, true], [0, true], [0, false]])
  })
})

describe('champions', () => {
  const j = (id: string, score: number, votesReceived = 0, roundsWon = 0, isBot = false) =>
    ({ id, isBot, score, votesReceived, roundsWon })
  test('robô nunca ganha', () => expect(champions([j('r', 99, 9, 7, true), j('a', 10), j('b', 5)])).toEqual(['a']))
  test('desempate por votos recebidos', () => expect(champions([j('a', 50, 2, 5), j('b', 50, 3, 0)])).toEqual(['b']))
  test('depois por rodadas vencidas', () => expect(champions([j('a', 50, 2, 1), j('b', 50, 2, 0)])).toEqual(['a']))
  test('persistindo, divide', () => expect(champions([j('a', 50, 2, 1), j('b', 50, 2, 1)])).toEqual(['a', 'b']))
  test('com 0 ponto não há campeão', () => expect(champions([j('a', 0), j('b', 0)])).toEqual([]))
})
