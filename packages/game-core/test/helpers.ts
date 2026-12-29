import {
  botPhrase, nextWakeAt, step,
  type Effect, type GameEvent, type MatchState, type PhaseName, type Rng, type ServerMsg,
} from '../src'
import { ptBR } from '../src/lang/pt-br'

/** Acaso repetível (mulberry32). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const validPhrase = (acronym: string, seed = 7) => botPhrase(acronym, ptBR, seeded(seed))

/** Uma sala simulada, com relógio próprio. */
export class Sim {
  state: MatchState | null = null
  now = 1_000_000
  effects: Effect[] = []
  private rng: Rng

  constructor(seed = 1, private serialize = false) {
    this.rng = seeded(seed)
  }

  get s(): MatchState {
    if (!this.state) throw new Error('sem partida')
    return this.state
  }

  send(event: GameEvent): Effect[] {
    const r = step(this.state, event, { now: this.now, rng: this.rng, pack: ptBR })
    this.state = this.serialize ? JSON.parse(JSON.stringify(r.state)) : r.state
    this.effects = r.effects
    return r.effects
  }

  join = (id: string) => this.send({ type: 'join', playerId: id, nick: `Nick ${id}` })
  disconnect = (id: string) => this.send({ type: 'disconnect', playerId: id })
  submit = (id: string, text = validPhrase(this.s.acronym)) => this.send({ type: 'submit', playerId: id, text })
  vote = (id: string, phraseId: string) => this.send({ type: 'vote', playerId: id, phraseId })
  voteOther = (id: string) => this.vote(id, this.s.phrases.find((p) => p.authorId !== id)!.id)

  advance(ms: number) {
    this.now += ms
  }

  tick(): Effect[] {
    this.now = nextWakeAt(this.state)!
    return this.send({ type: 'tick' })
  }

  /** Avança até a fase; não faz nada se já está nela. */
  until(phase: PhaseName) {
    if (this.s.phase === phase) return
    for (let i = 0; i < 10; i++) {
      this.tick()
      if (this.s.phase === phase) return
    }
    throw new Error(`nunca chegou em ${phase}`)
  }

  /** Até a escrita da rodada seguinte. */
  nextRound() {
    this.until('resultado')
    this.until('escrita')
  }

  /** Da escrita até o resultado, com todos agindo. */
  playRound(...ids: string[]) {
    this.until('escrita')
    for (const id of ids) this.submit(id)
    this.until('votacao')
    for (const id of ids) this.voteOther(id)
    this.until('resultado')
  }

  player = (id: string) => this.s.players.find((p) => p.id === id)!
  bots = () => this.s.players.filter((p) => p.isBot)

  /** Mensagens do último evento que chegam a este jogador. */
  seenBy(id: string): ServerMsg[] {
    return this.effects.flatMap((e) => (e.type === 'send' && (e.to === 'all' || e.to === id) ? [e.msg] : []))
  }

  got<T extends ServerMsg['tipo']>(id: string, tipo: T) {
    return this.seenBy(id).filter((m) => m.tipo === tipo) as Extract<ServerMsg, { tipo: T }>[]
  }
}
