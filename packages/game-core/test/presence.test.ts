import { describe, expect, test } from 'vitest'
import { humanIds, nextWakeAt, publicState } from '../src'
import { Sim } from './helpers'

const withPlayers = (...ids: string[]) => {
  const sim = new Sim()
  for (const id of ids) sim.join(id)
  return sim
}

describe('entrada', () => {
  test('até a metade da escrita: já escreve nesta rodada', () => {
    const sim = withPlayers('a')
    sim.advance(22_000)
    sim.join('b')
    expect(publicState(sim.s, 'b').podeEscrever).toBe(true)
    sim.submit('b')
    expect(sim.got('b', 'frase_aceita')).toHaveLength(1)
  })

  test('depois da metade: não escreve, vota nesta rodada e escreve na próxima', () => {
    const sim = withPlayers('a')
    sim.advance(23_000)
    sim.join('b')
    expect(sim.got('b', 'estado')[0]!.estado.podeEscrever).toBe(false)
    expect(sim.got('a', 'jogadores')).toHaveLength(1)
    sim.submit('b')
    expect(sim.got('b', 'erro')).toEqual([{ tipo: 'erro', codigo: 'nao_pode_escrever' }])
    sim.until('votacao')
    sim.voteOther('b')
    expect(sim.got('b', 'voto_aceito')).toHaveLength(1)
    sim.until('escrita')
    sim.submit('b')
    expect(sim.got('b', 'frase_aceita')).toHaveLength(1)
  })

  test('quem só observa a escrita não segura o encerramento antecipado', () => {
    const sim = withPlayers('a')
    sim.advance(23_000)
    sim.join('b')
    sim.submit('a')
    expect(sim.s.phaseEndsAt).toBe(sim.now + 3000)
  })

  test('quem só observa não dispara o encerramento antecipado', () => {
    const sim = withPlayers('a', 'c')
    sim.advance(23_000)
    sim.join('b')
    const end = sim.s.phaseEndsAt
    sim.disconnect('a')
    sim.disconnect('c')
    expect(sim.s.phaseEndsAt).toBe(end)
    expect(sim.s.paused).toBeNull()
  })

  test('quem chega a tempo depois de a escrita ser encurtada ganha o prazo normal', () => {
    const sim = withPlayers('a')
    const end = sim.s.phaseEndsAt
    sim.advance(5_000)
    sim.submit('a')
    expect(sim.s.phaseEndsAt).toBe(sim.now + 3000)
    sim.join('b')
    expect(sim.s.phaseEndsAt).toBe(end)
    expect(sim.got('b', 'estado')[0]!.estado).toMatchObject({ podeEscrever: true, terminaEm: end })
  })

  test('repetida de quem está conectado só reenvia o estado', () => {
    const sim = withPlayers('a')
    sim.join('a')
    expect(sim.s.players.filter((p) => p.id === 'a')).toHaveLength(1)
    expect(sim.effects.map((e) => e.type === 'send' && e.msg.tipo)).toEqual(['estado'])
  })
})

describe('robôs entre rodadas', () => {
  test('saem conforme entra gente, só na rodada seguinte', () => {
    const sim = withPlayers('a')
    sim.until('escrita')
    sim.join('b')
    expect(sim.bots()).toHaveLength(3)
    sim.nextRound()
    expect(sim.bots()).toHaveLength(2)
    sim.join('c')
    sim.join('d')
    sim.join('e')
    sim.playRound('a', 'b', 'c', 'd', 'e')
    sim.nextRound()
    expect(sim.bots()).toHaveLength(0)
  })

  test('voltam com 0 ponto quando alguém sai de vez', () => {
    const sim = withPlayers('a', 'b', 'c', 'd')
    sim.playRound('a', 'b', 'c', 'd')
    sim.nextRound()
    expect(sim.bots()).toHaveLength(0)
    sim.disconnect('d')
    sim.playRound('a', 'b', 'c')
    sim.advance(60_000)
    sim.send({ type: 'tick' })
    expect(sim.player('d')).toBeUndefined()
    sim.until('escrita')
    expect(sim.bots().map((p) => p.score)).toEqual([0])
  })
})

describe('queda com outra pessoa na sala', () => {
  test('partida segue e a pessoa volta em 59 s com os pontos', () => {
    const sim = withPlayers('a', 'b')
    sim.playRound('a', 'b')
    sim.player('b').score = 77
    sim.disconnect('b')
    expect(sim.s.paused).toBeNull()
    expect(sim.got('a', 'jogadores')[0]!.jogadores.find((j) => j.id === 'b')!.conectado).toBe(false)
    expect(humanIds(sim.state)).toEqual(['a', 'b'])
    sim.advance(59_000)
    sim.join('b')
    expect(sim.player('b')).toMatchObject({ score: 77, disconnectedAt: null })
  })

  test('depois de 60 s o próximo evento remove a pessoa e avisa', () => {
    const sim = withPlayers('a', 'b')
    sim.playRound('a', 'b')
    sim.player('b').score = 77
    sim.disconnect('b')
    sim.advance(60_000)
    sim.join('a')
    expect(humanIds(sim.state)).toEqual(['a'])
    expect(sim.got('a', 'jogadores')).toHaveLength(1)
    sim.join('b')
    expect(sim.player('b').score).toBe(0)
  })

  test('quem caiu não segura o encerramento antecipado nem o progresso', () => {
    const sim = withPlayers('a', 'b')
    sim.until('escrita')
    sim.submit('a')
    sim.disconnect('b')
    expect(sim.s.phaseEndsAt).toBe(sim.now + 3000)
  })

  const reloadWhileVoting = () => {
    const sim = withPlayers('a', 'b')
    sim.until('escrita')
    sim.submit('a')
    sim.submit('b')
    sim.until('votacao')
    const end = sim.s.phaseEndsAt
    sim.voteOther('a')
    sim.disconnect('b')
    expect(sim.s.phaseEndsAt).toBe(sim.now + 3000)
    sim.advance(1_500)
    return { sim, end }
  }

  test('quem recarrega a página volta com o prazo normal e ainda vota', () => {
    const { sim, end } = reloadWhileVoting()
    sim.join('b')
    expect(sim.s.phaseEndsAt).toBe(end)
    expect(sim.got('a', 'fase')[0]).toMatchObject({ fase: 'votacao', terminaEm: end })
    expect(sim.got('b', 'estado')[0]!.estado.terminaEm).toBe(end)
    sim.voteOther('b')
    expect(sim.s.phaseEndsAt).toBe(sim.now + 3000)
  })

  test('o prazo normal desconta o tempo em pausa', () => {
    const { sim, end } = reloadWhileVoting()
    sim.disconnect('a')
    sim.advance(10_000)
    sim.join('b')
    expect(sim.s.phaseEndsAt).toBe(end + 10_000)
  })

  test('quem já agiu e volta não estica a fase', () => {
    const sim = withPlayers('a', 'b')
    sim.until('escrita')
    sim.submit('a')
    sim.submit('b')
    const end = sim.s.phaseEndsAt
    sim.disconnect('b')
    sim.join('b')
    expect(sim.s.phaseEndsAt).toBe(end)
  })
})

describe('último humano cai', () => {
  test('pausa, sem robôs agindo', () => {
    const sim = withPlayers('a')
    sim.until('escrita')
    sim.advance(10_000)
    sim.disconnect('a')
    const paused = sim.s
    expect(paused.paused).toEqual({ at: sim.now, remainingMs: 35_000 })
    expect(nextWakeAt(paused)).toBe(sim.now + 60_000)
    sim.advance(59_000)
    sim.send({ type: 'tick' })
    expect(sim.s).toEqual(paused)
  })

  test('volta em 30 s na votação: retoma de onde parou', () => {
    const sim = withPlayers('a')
    sim.until('escrita')
    sim.submit('a')
    sim.until('votacao')
    sim.s.botPlan = Object.fromEntries(sim.bots().map((b) => [b.id, sim.now + 15_000]))
    sim.advance(5_000)
    sim.disconnect('a')
    const before = sim.s
    sim.advance(30_000)
    sim.join('a')
    expect(sim.s).toMatchObject({ phase: 'votacao', phaseEndsAt: sim.now + 20_000, paused: null, phrases: before.phrases })
    expect(Object.values(sim.s.botPlan)).toEqual([sim.now + 10_000, sim.now + 10_000, sim.now + 10_000])
    expect(sim.s.votes).toEqual({})
    expect(sim.got('a', 'retomada')).toEqual([{ tipo: 'retomada', agora: sim.now, terminaEm: sim.now + 20_000 }])
    expect(sim.got('a', 'estado')[0]!.estado.suaFrase).toBe(before.submissions.a!.text)
  })

  test('pessoa nova retoma a partida pausada', () => {
    const sim = withPlayers('a')
    sim.playRound('a')
    sim.disconnect('a')
    sim.advance(20_000)
    sim.join('b')
    expect(sim.s).toMatchObject({ round: 1, phase: 'resultado', paused: null })
    expect(humanIds(sim.state)).toEqual(['a', 'b'])
  })

  test('pessoa nova que retoma sozinha a escrita já escreve nesta rodada', () => {
    const sim = withPlayers('a')
    sim.until('escrita')
    sim.disconnect('a')
    sim.advance(5_000)
    sim.join('b')
    expect(sim.got('b', 'estado')[0]!.estado.podeEscrever).toBe(true)
    sim.submit('b')
    expect(sim.got('b', 'frase_aceita')).toHaveLength(1)
  })

  test('não volta em 60 s: a partida é descartada', () => {
    const sim = withPlayers('a')
    sim.disconnect('a')
    sim.tick()
    expect(sim.state).toBeNull()
    expect(nextWakeAt(sim.state)).toBeNull()
    expect(humanIds(sim.state)).toEqual([])
  })

  test('volta depois de 60 s, antes do tick: partida nova', () => {
    const sim = withPlayers('a')
    sim.playRound('a')
    sim.disconnect('a')
    sim.advance(61_000)
    sim.join('a')
    expect(sim.s).toMatchObject({ round: 1, phase: 'escrita', paused: null })
    expect(sim.player('a').score).toBe(0)
  })
})

describe('inatividade', () => {
  test('duas rodadas paradas removem o jogador', () => {
    const sim = withPlayers('a', 'b')
    sim.playRound('a')
    sim.nextRound()
    expect(sim.player('b').idleRounds).toBe(1)
    sim.playRound('a')
    sim.tick()
    expect(sim.effects).toContainEqual({ type: 'kick', playerId: 'b', reason: 'inativo' })
    expect(humanIds(sim.state)).toEqual(['a'])
    expect(sim.bots()).toHaveLength(3)
  })

  test('agir em uma delas zera a conta', () => {
    const sim = withPlayers('a', 'b')
    sim.playRound('a')
    sim.until('votacao')
    sim.voteOther('b')
    sim.nextRound()
    expect(sim.player('b').idleRounds).toBe(0)
  })

  test('rodada em que não podia escrever não conta', () => {
    const sim = withPlayers('a')
    sim.advance(23_000)
    sim.join('b')
    sim.playRound('a')
    sim.nextRound()
    expect(sim.player('b').idleRounds).toBe(0)
  })

  test('se era o último humano, a partida acaba', () => {
    const sim = withPlayers('a')
    for (let i = 0; i < 20 && sim.state; i++) sim.tick()
    expect(sim.state).toBeNull()
    expect(sim.effects).toEqual([{ type: 'kick', playerId: 'a', reason: 'inativo' }])
  })

  test('se só resta alguém que caiu, a partida pausa', () => {
    const sim = withPlayers('a', 'b')
    sim.playRound('b')
    sim.until('votacao')
    sim.until('resultado')
    sim.player('b').idleRounds = 0
    sim.disconnect('b')
    sim.tick()
    expect(humanIds(sim.state)).toEqual(['b'])
    expect(sim.s.paused).not.toBeNull()
  })
})
