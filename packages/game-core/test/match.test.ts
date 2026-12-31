import { describe, expect, test } from 'vitest'
import { nextWakeAt, parseClientMsg, publicState } from '../src'
import { Sim, validPhrase } from './helpers'

/** Sala só com humanos, sem robôs, já na escrita. */
function humansOnly(...ids: string[]) {
  const sim = new Sim()
  for (const id of ids) sim.join(id)
  sim.s.players = sim.s.players.filter((p) => !p.isBot)
  sim.s.botPlan = {}
  return sim
}

test('primeiro humano inicia a partida', () => {
  const sim = new Sim()
  sim.join('a')
  expect(sim.s).toMatchObject({ round: 1, phase: 'escrita', phaseEndsAt: sim.now + 45_000 })
  expect(sim.s.players).toHaveLength(4)
  expect(sim.bots()).toHaveLength(3)
  expect(sim.s.acronym).toHaveLength(4)
  expect(sim.got('a', 'estado')[0]).toMatchObject({ voceId: 'a', agora: sim.now, estado: { fase: 'escrita', rodada: 1, podeEscrever: true } })
})

test('sequência, tamanhos e durações da partida inteira', () => {
  const sim = new Sim()
  sim.join('a')
  const lengths: number[] = []
  const writes: number[] = []
  const others: number[][] = []
  for (let r = 1; r <= 6; r++) {
    expect(sim.s).toMatchObject({ round: r, phase: 'escrita' })
    lengths.push(sim.s.acronym.length)
    writes.push(sim.s.phaseEndsAt - sim.now)
    sim.submit('a')
    sim.tick()
    expect(sim.s.phase).toBe('votacao')
    const vote = sim.s.phaseEndsAt - sim.now
    sim.voteOther('a')
    sim.tick()
    expect(sim.s.phase).toBe('resultado')
    others.push([vote, sim.s.phaseEndsAt - sim.now])
    sim.tick()
  }
  expect(lengths).toEqual([4, 4, 6, 6, 8, 8])
  expect(writes).toEqual([45000, 45000, 60000, 60000, 90000, 90000])
  expect(others).toEqual([25000, 25000, 30000, 30000, 45000, 45000].map((v) => [v, 7000]))
  expect(sim.s.phase).toBe('podio')
  expect(sim.s.phaseEndsAt - sim.now).toBe(15000)
  expect(new Set(sim.s.usedThemes).size).toBe(6)
})

describe('escrita', () => {
  test('encerra 3 s depois que todos os humanos enviaram, e os robôs participam', () => {
    const sim = new Sim()
    sim.join('a')
    sim.until('escrita')
    sim.advance(10_000)
    sim.submit('a')
    expect(sim.s.phaseEndsAt).toBe(sim.now + 3000)
    expect(sim.got('a', 'fase')[0]).toMatchObject({ fase: 'escrita', terminaEm: sim.now + 3000 })
    sim.tick()
    expect(sim.s.phase).toBe('votacao')
    expect(sim.s.phrases).toHaveLength(4)
    expect(sim.s.phrases.map((p) => p.id)).toEqual(['f1', 'f2', 'f3', 'f4'])
  })

  test('o encerramento antecipado nunca prorroga', () => {
    const sim = new Sim()
    sim.join('a')
    sim.until('escrita')
    const end = sim.s.phaseEndsAt
    sim.now = end - 1000
    sim.submit('a')
    expect(sim.s.phaseEndsAt).toBe(end)
  })

  test('com dois humanos, espera os dois', () => {
    const sim = humansOnly('a', 'b')
    const end = sim.s.phaseEndsAt
    sim.submit('a')
    expect(sim.s.phaseEndsAt).toBe(end)
    sim.submit('b')
    expect(sim.s.phaseEndsAt).toBe(sim.now + 3000)
  })

  test('a frase enviada é definitiva', () => {
    const sim = humansOnly('a', 'b')
    sim.submit('a', validPhrase(sim.s.acronym, 1))
    expect(sim.got('b', 'progresso')).toEqual([{ tipo: 'progresso', feitos: 1, total: 2 }])
    sim.advance(5000)
    const before = sim.s.submissions.a
    sim.submit('a', validPhrase(sim.s.acronym, 2))
    expect(sim.effects).toEqual([{ type: 'send', to: 'a', msg: { tipo: 'erro', codigo: 'ja_enviou' } }])
    expect(sim.s.submissions.a).toEqual(before)
  })

  test('recusa só para o autor, que ainda pode corrigir', () => {
    const sim = humansOnly('a', 'b')
    sim.submit('a', '123')
    expect(sim.got('a', 'frase_recusada')).toEqual([{ tipo: 'frase_recusada', motivo: 'nao_comeca_com_letra' }])
    expect(sim.seenBy('b')).toEqual([])
    sim.submit('a')
    expect(sim.got('a', 'frase_aceita')).toHaveLength(1)
  })

  test('ação de robô vencida entra no próximo evento', () => {
    const sim = new Sim()
    sim.join('a')
    sim.until('escrita')
    sim.now = Math.max(...Object.values(sim.s.botPlan))
    sim.submit('a', 'inválida demais para a sigla sorteada agora')
    expect(sim.got('a', 'progresso').at(-1)).toEqual({ tipo: 'progresso', feitos: 3, total: 4 })
  })

  test('nenhuma frase: pula a votação e ninguém pontua', () => {
    const sim = humansOnly('a', 'b', 'c', 'd')
    sim.tick()
    expect(sim.s).toMatchObject({ phase: 'resultado', results: [] })
    expect(sim.s.players.map((p) => p.score)).toEqual([0, 0, 0, 0])
  })

  test('frase única: pula a votação e vale 10', () => {
    const sim = humansOnly('a', 'b', 'c', 'd')
    sim.submit('b')
    sim.tick()
    expect(sim.s.phase).toBe('resultado')
    expect(sim.s.players.map((p) => p.score)).toEqual([0, 10, 0, 0])
  })
})

describe('sigilo', () => {
  test('na escrita ninguém recebe a frase de outro', () => {
    const sim = humansOnly('a', 'b')
    const text = validPhrase(sim.s.acronym)
    sim.submit('a', text)
    expect(JSON.stringify(sim.seenBy('b'))).not.toContain(text)
    expect(JSON.stringify(publicState(sim.s, 'b'))).not.toContain(text)
    expect(publicState(sim.s, 'a').suaFrase).toBe(text)
  })

  test('na votação as frases vão sem autor nem marca de robô', () => {
    const sim = new Sim()
    sim.join('a')
    sim.until('escrita')
    sim.submit('a')
    sim.tick()
    const [msg] = sim.got('a', 'votacao')
    expect(msg!.frases).toHaveLength(4)
    for (const f of [...msg!.frases, ...publicState(sim.s, 'a').frases]) expect(Object.keys(f).sort()).toEqual(['id', 'texto'])
    const own = sim.s.phrases.find((p) => p.authorId === 'a')!.id
    expect(msg!.suaFraseId).toBe(own)
    expect(publicState(sim.s, 'a')).toMatchObject({ suaFraseId: own, resultado: [] })
  })
})

describe('votação', () => {
  const voting = () => {
    const sim = humansOnly('a', 'b', 'c')
    for (const id of ['a', 'b', 'c']) sim.submit(id)
    sim.tick()
    const of = (id: string) => sim.s.phrases.find((p) => p.authorId === id)!.id
    return { sim, of }
  }

  test('voto na própria frase ou em id inexistente é recusado', () => {
    const { sim, of } = voting()
    for (const id of [of('a'), 'f99']) {
      sim.vote('a', id)
      expect(sim.got('a', 'erro')).toEqual([{ tipo: 'erro', codigo: 'voto_invalido' }])
    }
    expect(sim.s.votes).toEqual({})
  })

  test('segundo voto substitui o primeiro', () => {
    const { sim, of } = voting()
    sim.vote('a', of('b'))
    sim.vote('a', of('c'))
    expect(sim.got('a', 'voto_aceito')).toEqual([{ tipo: 'voto_aceito', fraseId: of('c') }])
    expect(sim.s.votes).toEqual({ a: of('c') })
    expect(publicState(sim.s, 'a').seuVoto).toBe(of('c'))
  })

  test('resultado revela autores, votos e pontos', () => {
    const { sim, of } = voting()
    sim.vote('a', of('b'))
    sim.vote('b', of('a'))
    sim.vote('c', of('a'))
    sim.tick()
    const [msg] = sim.got('b', 'resultado')
    expect(msg!.frases.find((f) => f.autorId === 'a')).toMatchObject({ votos: 2, maisVotada: true, anulada: false })
    expect(msg!.jogadores.find((j) => j.id === 'a')!.pontos).toBeGreaterThanOrEqual(40)
    expect(publicState(sim.s, 'b').resultado).toEqual(msg!.frases)
  })
})

test('ação fora de fase dá erro e não muda o estado', () => {
  const sim = humansOnly('a', 'b')
  let before = structuredClone(sim.s)
  sim.vote('a', 'f1')
  expect(sim.effects).toEqual([{ type: 'send', to: 'a', msg: { tipo: 'erro', codigo: 'fora_de_fase' } }])
  expect(sim.s).toEqual(before)
  sim.submit('a')
  sim.submit('b')
  sim.tick()
  before = structuredClone(sim.s)
  sim.submit('a')
  expect(sim.got('a', 'erro')).toEqual([{ tipo: 'erro', codigo: 'fora_de_fase' }])
  expect(sim.s).toEqual(before)
})

test('tick adiantado não muda de fase', () => {
  const sim = new Sim()
  sim.join('a')
  sim.advance(1000)
  sim.send({ type: 'tick' })
  expect(sim.s.phase).toBe('escrita')
  expect(nextWakeAt(sim.state)).toBe(sim.s.phaseEndsAt)
  expect(nextWakeAt(null)).toBeNull()
})

test('acumulado entre rodadas ignora votos anulados', () => {
  const sim = humansOnly('a', 'b', 'c', 'd')
  for (let r = 0; r < 2; r++) {
    if (r > 0) sim.until('escrita')
    for (const id of ['a', 'b', 'c', 'd']) sim.submit(id)
    sim.until('votacao')
    const of = (id: string) => sim.s.phrases.find((p) => p.authorId === id)!.id
    // d recebe um voto, mas não vota: anulado. a ganha a rodada com 2.
    sim.vote('a', of('d'))
    sim.vote('b', of('a'))
    sim.vote('c', of('a'))
    sim.until('resultado')
  }
  expect(sim.player('a')).toMatchObject({ score: 90, votesReceived: 4, roundsWon: 2 })
  expect(sim.player('d')).toMatchObject({ score: 0, votesReceived: 0, roundsWon: 0 })
})

test('pódio só com humano campeão, depois nova partida zerada', () => {
  const sim = new Sim(3)
  sim.join('a')
  for (let r = 1; r <= 6; r++) sim.playRound('a')
  expect(sim.player('a').score).toBeGreaterThan(0)
  sim.tick()
  expect(sim.s).toMatchObject({ phase: 'podio', champions: ['a'] })
  expect(sim.got('a', 'podio')[0]).toMatchObject({ campeoes: ['a'] })
  expect(publicState(sim.s, 'a').campeoes).toEqual(['a'])
  sim.tick()
  expect(sim.s).toMatchObject({ round: 1, phase: 'escrita', champions: [] })
  expect(sim.s.players.every((p) => p.score === 0 && p.votesReceived === 0 && p.roundsWon === 0)).toBe(true)
  expect(sim.s.players.filter((p) => !p.isBot).map((p) => p.id)).toEqual(['a'])
})

test('estado serializável: ida e volta por JSON não muda o desfecho', () => {
  const run = (serialize: boolean) => {
    const sim = new Sim(9, serialize)
    sim.join('a')
    for (let r = 1; r <= 6; r++) sim.playRound('a')
    return sim.s
  }
  expect(run(true)).toEqual(run(false))
})

test('step não altera o estado recebido', () => {
  const sim = new Sim()
  sim.join('a')
  const before = sim.s
  const copy = structuredClone(before)
  sim.tick()
  expect(before).toEqual(copy)
})

test('parseClientMsg', () => {
  expect(parseClientMsg('{"tipo":"votar","fraseId":"f1","x":1}')).toEqual({ tipo: 'votar', fraseId: 'f1' })
  expect(parseClientMsg('{"tipo":"enviar_frase","texto":"oi"}')).toEqual({ tipo: 'enviar_frase', texto: 'oi' })
  for (const bad of ['{', '[]', 'null', '1', '{"tipo":"votar"}', '{"tipo":"votar","fraseId":1}', '{"tipo":"x"}', new ArrayBuffer(4), undefined])
    expect(parseClientMsg(bad)).toBeNull()
  expect(parseClientMsg(JSON.stringify({ tipo: 'enviar_frase', texto: 'a'.repeat(2000) }))).toBeNull()
})

describe('sala aberta antes da mudança de regras', () => {
  /** Estado gravado pela versão de 7 rodadas, com a tela de sorteio. */
  const legacy = (round: number, acronym: string) => {
    const sim = new Sim()
    sim.join('a')
    Object.assign(sim.s, { round, acronym, phase: 'sorteio', phaseEndsAt: sim.now + 3000, fullEndsAt: sim.now + 3000, botPlan: {} })
    delete sim.s.usedAcronyms
    return sim
  }

  test.each([[7, 'CMSPTDEB'], [3, 'CMSPT'], [6, 'CMSPTDE']])('rodada %i com a sigla %s vai até o fim', (round, acronym) => {
    const sim = legacy(round, acronym)
    sim.until('escrita')
    expect(sim.s.phaseEndsAt).toBeGreaterThan(sim.now + 40_000)
    sim.playRound('a')
    expect(sim.s.phrases).toHaveLength(4)
    sim.tick()
    expect(sim.s.phase).toBe(round < 6 ? 'escrita' : 'podio')
  })
})

test('com robôs, siglas e frases não se repetem na partida nem na seguinte', () => {
  const sim = new Sim(5)
  sim.join('a')
  const acronyms: string[] = []
  const phrases: string[] = []
  for (let r = 1; r <= 12; r++) {
    sim.playRound('a')
    acronyms.push(sim.s.acronym.slice(0, 4))
    phrases.push(...sim.s.phrases.filter((p) => p.authorId !== 'a').map((p) => p.text))
    if (sim.s.round === 6) sim.until('podio')
  }
  expect(new Set(acronyms).size).toBe(12)
  expect(new Set(phrases).size).toBe(36)
})

describe('frase da partida', () => {
  test('é a mais votada entre as de gente, chega no pódio e zera na partida seguinte', () => {
    const sim = new Sim(4)
    sim.join('a')
    sim.join('b')
    sim.join('c')
    const recebidas: { texto: string; votos: number; pontos: number; sigla: string; tema: string }[] = []
    for (let r = 1; r <= 6; r++) {
      sim.playRound('a', 'b', 'c')
      expect(publicState(sim.s, 'a').melhorFrase).toBeNull()
      for (const f of sim.s.results)
        if (['a', 'b', 'c'].includes(f.authorId) && f.votes > 0 && !f.annulled)
          recebidas.push({ texto: f.text, votos: f.votes, pontos: f.points, sigla: sim.s.acronym, tema: sim.s.theme })
    }
    sim.tick()
    recebidas.sort((x, y) => y.votos - x.votos || y.pontos - x.pontos)
    const { melhorFrase } = sim.got('a', 'podio')[0]!
    const { pontos, votos, ...esperada } = recebidas[0]!
    expect(melhorFrase).toMatchObject(esperada)
    expect(melhorFrase!.apelido).toBe(`Nick ${melhorFrase!.autorId}`)
    expect(publicState(sim.s, 'b').melhorFrase).toEqual(melhorFrase)
    sim.tick()
    expect(sim.s.best).toBeNull()
  })

  test('sem voto em frase de gente, não há frase da partida', () => {
    const sim = new Sim(2)
    sim.join('a')
    for (let r = 1; r <= 6; r++) {
      sim.until('escrita')
      sim.submit('a')
      // Sem votar, a frase é anulada.
      sim.until('resultado')
      sim.player('a').idleRounds = 0
    }
    sim.tick()
    expect(sim.got('a', 'podio')[0]!.melhorFrase).toBeNull()
  })
})

describe('frase da partida de quem foi bloqueado', () => {
  const comMelhor = () => {
    const sim = new Sim(4)
    for (const id of ['a', 'b', 'c']) sim.join(id)
    while (!sim.s.best) sim.playRound('a', 'b', 'c')
    return { sim, autor: sim.s.best.authorId, outro: ['a', 'b', 'c'].find((id) => id !== sim.s.best!.authorId)! }
  }

  test('sai na hora, e a que ele já tinha enviado também não entra', () => {
    const { sim, autor } = comMelhor()
    sim.until('escrita')
    const outros = ['a', 'b', 'c'].filter((id) => id !== autor)
    sim.submit(autor)
    sim.send({ type: 'block', playerId: autor })
    expect(sim.s.best).toBeNull()
    for (const id of outros) sim.submit(id)
    sim.until('votacao')
    const dele = sim.s.phrases.find((p) => p.authorId === autor)!
    for (const id of outros) sim.vote(id, dele.id)
    sim.until('resultado')
    expect(sim.s.best?.authorId).not.toBe(autor)
  })

  test('no pódio, a tela dos outros é atualizada', () => {
    const { sim, autor, outro } = comMelhor()
    sim.s.round = 6
    sim.until('podio')
    sim.send({ type: 'block', playerId: autor })
    expect(sim.got(outro, 'podio')[0]!.melhorFrase).toBeNull()
  })

  test('vale até com a sala parada', () => {
    const { sim, autor } = comMelhor()
    for (const id of ['a', 'b', 'c']) sim.disconnect(id)
    expect(sim.s.paused).not.toBeNull()
    sim.send({ type: 'block', playerId: autor })
    expect(sim.s.best).toBeNull()
  })
})

test('as frases da rodada ficam guardadas durante a seguinte, até na partida nova', () => {
  const sim = new Sim(4)
  sim.join('a')
  for (const rodada of [1, 6]) {
    sim.s.round = rodada
    sim.playRound('a')
    const { phrases } = sim.s
    sim.until('escrita')
    expect(sim.s.previousPhrases).toEqual(phrases)
    expect(sim.s.phrases).toEqual([])
  }
})
