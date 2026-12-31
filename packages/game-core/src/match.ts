import { botAcronym, botActionAt, botPhrase, botVote } from './bots'
import {
  ACRONYM_LENGTHS, EARLY_END_MS, GRACE_MS, MAX_IDLE_ROUNDS, MIN_PLAYERS, PODIUM_MS, RESULT_MS, TOTAL_ROUNDS, VOTE_MS, WRITE_MS,
} from './config'
import { drawAcronym, drawTheme, shuffle } from './draw'
import { checkPhrase } from './phrase'
import type { ErrorCode, ServerMsg } from './protocol'
import { champions, scoreRound, type PhraseResult } from './score'
import type { Ctx, Effect, GameEvent, MatchState, PhaseName, Player } from './types'
import { anonymous, ownPhraseId, publicState, toJogador, toMelhorFrase, toResultado } from './view'

export interface StepResult {
  state: MatchState | null
  effects: Effect[]
}

/** Quando a sala precisa acordar para mandar um 'tick'. */
export function nextWakeAt(state: MatchState | null): number | null {
  if (!state) return null
  return state.paused ? state.paused.at + GRACE_MS : state.phaseEndsAt
}

/** Pessoas com lugar na sala, inclusive quem caiu e ainda pode voltar. */
export function humanIds(state: MatchState | null): string[] {
  return state ? state.players.filter((p) => !p.isBot).map((p) => p.id) : []
}

/** Aplica um evento. Não altera o estado recebido. */
export function step(prev: MatchState | null, event: GameEvent, ctx: Ctx): StepResult {
  const effects: Effect[] = []
  const expired = prev?.paused && ctx.now >= prev.paused.at + GRACE_MS
  if (!prev || expired) {
    if (event.type !== 'join') return { state: null, effects }
    const m = new Match(emptyState(), ctx, effects)
    m.start([newPlayer(event.playerId, event.nick, false, 1)])
    m.sendState(event.playerId)
    return { state: m.s, effects }
  }
  const m = new Match(structuredClone(prev), ctx, effects)
  m.handle(event)
  return { state: humanIds(m.s).length > 0 ? m.s : null, effects }
}

function emptyState(): MatchState {
  return {
    round: 0, phase: 'escrita', phaseEndsAt: 0, fullEndsAt: 0, acronym: '', theme: '', universe: null, usedThemes: [], usedAcronyms: [], players: [],
    submissions: {}, phrases: [], votes: {}, botPlan: {}, results: [], champions: [], best: null, paused: null,
  }
}

function newPlayer(id: string, nick: string, isBot: boolean, writesFromRound: number): Player {
  return {
    id, nick, isBot, writesFromRound,
    disconnectedAt: null, idleRounds: 0, score: 0, votesReceived: 0, roundsWon: 0,
  }
}

/** Valor da rodada. Sala da versão anterior pode estar numa rodada que não existe mais: vale o último. */
const ofRound = (list: readonly number[], round: number): number => list[round - 1] ?? list.at(-1)!

/** Uma cópia do estado sendo alterada por um único evento. */
class Match {
  constructor(public s: MatchState, private ctx: Ctx, private effects: Effect[]) {}

  handle(event: GameEvent) {
    if (event.type === 'block') this.block(event.playerId)
    const resuming = this.s.paused !== null
    if (this.s.paused) {
      if (event.type !== 'join') return
      this.resume(this.s.paused)
    }
    this.dropExpired()
    const phase = this.s.phase
    const doneBefore = this.doneCount()
    this.runBots(false)

    if (event.type === 'join') this.join(event.playerId, event.nick, resuming)
    if (event.type === 'disconnect' || event.type === 'block') this.disconnect(event.playerId)
    if (event.type === 'submit') this.submit(event.playerId, event.text)
    if (event.type === 'vote') this.vote(event.playerId, event.phraseId)
    if (event.type === 'tick' && this.ctx.now >= this.s.phaseEndsAt) this.nextPhase()

    if (!this.s.players.some((p) => !p.isBot && p.disconnectedAt === null)) return this.pause()
    if (this.s.phase !== phase) return
    if (this.doneCount() !== doneBefore) this.sendProgress()
    this.maybeEndEarly()
  }

  // --- mensagens ---

  private send(to: string, msg: ServerMsg) {
    this.effects.push({ type: 'send', to, msg })
  }

  private error(to: string, codigo: ErrorCode) {
    this.send(to, { tipo: 'erro', codigo })
  }

  sendState(playerId: string) {
    this.send(playerId, {
      tipo: 'estado', agora: this.ctx.now, voceId: playerId, estado: publicState(this.s, playerId),
    })
  }

  private sendPlayers() {
    this.send('all', { tipo: 'jogadores', jogadores: this.s.players.map(toJogador) })
  }

  private sendPhase() {
    const { phase, round, phaseEndsAt, acronym, theme, universe } = this.s
    this.send('all', {
      tipo: 'fase', agora: this.ctx.now, fase: phase, rodada: round, terminaEm: phaseEndsAt, sigla: acronym, tema: theme,
      universo: universe ?? null,
    })
  }

  private sendProgress() {
    this.send('all', { tipo: 'progresso', feitos: this.doneCount(), total: this.actors().length })
  }

  // --- quem age em cada fase ---

  private find(id: string): Player | undefined {
    return this.s.players.find((p) => p.id === id)
  }

  private canWrite(p: Player): boolean {
    return this.s.round >= p.writesFromRound
  }

  /** Quem pode agir na fase atual. */
  private actors(): Player[] {
    if (this.s.phase !== 'escrita' && this.s.phase !== 'votacao') return []
    const present = this.s.players.filter((p) => p.disconnectedAt === null || this.hasActed(p))
    return this.s.phase === 'escrita' ? present.filter((p) => this.canWrite(p)) : present
  }

  private hasActed(p: Player): boolean {
    return p.id in (this.s.phase === 'escrita' ? this.s.submissions : this.s.votes)
  }

  private doneCount(): number {
    return this.actors().filter((p) => this.hasActed(p)).length
  }

  private maybeEndEarly() {
    const waitingFor = this.actors().filter((p) => !p.isBot)
    if (waitingFor.length === 0 || !waitingFor.every((p) => this.hasActed(p))) return
    const end = this.ctx.now + EARLY_END_MS
    if (end >= this.s.phaseEndsAt) return
    this.s.phaseEndsAt = end
    this.sendPhase()
  }

  /** A fase foi encurtada sem esta pessoa, que chegou ou voltou a tempo de agir: vale o prazo normal. */
  private undoEarlyEnd(player: Player) {
    if (this.s.phaseEndsAt >= this.s.fullEndsAt) return
    if (!this.actors().includes(player) || this.hasActed(player)) return
    this.s.phaseEndsAt = this.s.fullEndsAt
    this.sendPhase()
  }

  // --- ações dos jogadores ---

  private join(id: string, nick: string, resuming: boolean) {
    const known = this.find(id)
    if (known) {
      known.nick = nick
      if (known.disconnectedAt !== null) {
        known.disconnectedAt = null
        this.sendPlayers()
        this.undoEarlyEnd(known)
      }
    } else {
      // Até a metade do tempo ainda dá para escrever. Quem retoma sozinho uma sala pausada não fica assistindo só robôs.
      const halfLeft = this.s.fullEndsAt - this.ctx.now >= ofRound(WRITE_MS, this.s.round) / 2
      const writesNow = this.s.phase === 'sorteio' || (this.s.phase === 'escrita' && (resuming || halfLeft))
      const from = writesNow ? this.s.round : this.s.round + 1
      const player = newPlayer(id, nick, false, from)
      this.s.players.push(player)
      this.sendPlayers()
      this.undoEarlyEnd(player)
    }
    this.sendState(id)
  }

  private disconnect(id: string) {
    const player = this.find(id)
    if (!player || player.disconnectedAt !== null) return
    player.disconnectedAt = this.ctx.now
    this.sendPlayers()
  }

  private block(id: string) {
    const player = this.find(id)
    if (player) player.blocked = true
    if (this.s.best?.authorId !== id) return
    this.s.best = null
    if (this.s.phase === 'podio') this.sendPodium()
  }

  private submit(id: string, text: string) {
    const player = this.find(id)
    if (!player) return
    if (this.s.phase !== 'escrita') return this.error(id, 'fora_de_fase')
    if (!this.canWrite(player)) return this.error(id, 'nao_pode_escrever')
    if (id in this.s.submissions) return this.error(id, 'ja_enviou')
    const check = checkPhrase(text, this.s.acronym, this.ctx.pack)
    if (!check.ok) return this.send(id, { tipo: 'frase_recusada', motivo: check.reason })
    this.s.submissions[id] = { text: check.text, at: this.ctx.now }
    this.send(id, { tipo: 'frase_aceita', texto: check.text })
  }

  private vote(id: string, phraseId: string) {
    if (!this.find(id)) return
    if (this.s.phase !== 'votacao') return this.error(id, 'fora_de_fase')
    const phrase = this.s.phrases.find((p) => p.id === phraseId)
    if (!phrase || phrase.authorId === id) return this.error(id, 'voto_invalido')
    this.s.votes[id] = phraseId
    this.send(id, { tipo: 'voto_aceito', fraseId: phraseId })
  }

  // --- presença ---

  /** Sem ninguém conectado: guarda o tempo que faltava e para tudo. */
  private pause() {
    const { now } = this.ctx
    this.s.paused = { at: now, remainingMs: Math.max(0, this.s.phaseEndsAt - now) }
  }

  private resume({ at, remainingMs }: { at: number; remainingMs: number }) {
    const { now } = this.ctx
    this.s.paused = null
    this.s.phaseEndsAt = now + remainingMs
    this.s.fullEndsAt += now - at
    for (const id of Object.keys(this.s.botPlan)) this.s.botPlan[id]! += now - at
    this.send('all', { tipo: 'retomada', agora: now, terminaEm: this.s.phaseEndsAt })
  }

  private dropExpired() {
    const gone = (p: Player) => p.disconnectedAt !== null && this.ctx.now - p.disconnectedAt >= GRACE_MS
    if (!this.s.players.some(gone)) return
    this.s.players = this.s.players.filter((p) => !gone(p))
    this.sendPlayers()
  }

  /** No fim da rodada: conta quem ficou parado e remove quem passou do limite. */
  private dropIdle() {
    for (const p of this.s.players) {
      if (p.isBot || p.disconnectedAt !== null || !this.canWrite(p)) continue
      p.idleRounds = p.id in this.s.submissions || p.id in this.s.votes ? 0 : p.idleRounds + 1
    }
    const idle = this.s.players.filter((p) => p.idleRounds >= MAX_IDLE_ROUNDS)
    if (idle.length === 0) return
    for (const p of idle) this.effects.push({ type: 'kick', playerId: p.id, reason: 'inativo' })
    this.s.players = this.s.players.filter((p) => !idle.includes(p))
    if (humanIds(this.s).length > 0) this.sendPlayers()
  }

  // --- robôs ---

  private planBots(durationMs: number) {
    this.s.botPlan = {}
    for (const p of this.s.players)
      if (p.isBot) this.s.botPlan[p.id] = botActionAt(this.ctx.now, durationMs, this.ctx.rng)
  }

  /** Aplica as ações de robô cujo horário já passou, ou todas, ao fechar a fase. */
  private runBots(all: boolean) {
    const { rng, pack, now } = this.ctx
    for (const [id, at] of Object.entries(this.s.botPlan)) {
      if (!all && at > now) continue
      delete this.s.botPlan[id]
      if (this.s.phase === 'escrita')
        this.s.submissions[id] = { text: botPhrase(this.s.acronym, pack, rng, Object.values(this.s.submissions).map((x) => x.text)), at: Math.min(at, now) }
      if (this.s.phase === 'votacao') {
        const choice = botVote(this.s.phrases, id, rng)
        if (choice) this.s.votes[id] = choice
      }
    }
  }

  /** Entre rodadas: robôs completam a sala e saem conforme entram pessoas. */
  private adjustBots() {
    const humans = this.s.players.filter((p) => !p.isBot)
    const bots = this.s.players.filter((p) => p.isBot).slice(0, Math.max(0, MIN_PLAYERS - humans.length))
    while (humans.length + bots.length < MIN_PLAYERS) {
      const free = this.ctx.pack.botNames.filter((n) => !bots.some((b) => b.nick === n))
      const nick = shuffle(free, this.ctx.rng)[0]!
      bots.push(newPlayer(`robo:${nick}`, nick, true, this.s.round))
    }
    const changed = humans.length + bots.length !== this.s.players.length || bots.some((b) => !this.find(b.id))
    this.s.players = [...humans, ...bots]
    if (changed) this.sendPlayers()
  }

  // --- fases ---

  start(humans: Player[]) {
    this.s = { ...emptyState(), players: humans, usedAcronyms: this.s.usedAcronyms ?? [], phrases: this.s.phrases }
    this.startRound(1)
  }

  private enter(phase: PhaseName, durationMs: number) {
    this.s.phase = phase
    this.s.phaseEndsAt = this.ctx.now + durationMs
    this.s.fullEndsAt = this.s.phaseEndsAt
    this.sendPhase()
  }

  private nextPhase() {
    this.runBots(true)
    switch (this.s.phase) {
      case 'sorteio': return this.startWriting()
      case 'escrita': return this.startVoting()
      case 'votacao': return this.showResults()
      case 'resultado':
        this.dropIdle()
        if (humanIds(this.s).length === 0) return
        return this.s.round < TOTAL_ROUNDS ? this.startRound(this.s.round + 1) : this.showPodium()
      case 'podio': return this.restart()
    }
  }

  private startRound(round: number) {
    const { rng, pack, universeId } = this.ctx
    const s = this.s
    s.round = round
    const theme = drawTheme(s.usedThemes, pack, rng, universeId)
    s.theme = theme.text
    s.universe = theme.universe
    s.usedThemes.push(s.theme)
    s.submissions = {}
    s.previousPhrases = s.phrases
    s.phrases = []
    s.votes = {}
    s.botPlan = {}
    s.results = []
    this.adjustBots()
    // Com robô na sala, a sigla é uma das que têm frase pronta.
    const length = ofRound(ACRONYM_LENGTHS, round)
    const recent = s.usedAcronyms ?? []
    s.acronym = s.players.some((p) => p.isBot) ? botAcronym(length, pack, rng, recent) : drawAcronym(length, pack, rng)
    s.usedAcronyms = [...recent, s.acronym].slice(-2 * TOTAL_ROUNDS)
    this.startWriting()
  }

  private startWriting() {
    const duration = ofRound(WRITE_MS, this.s.round)
    this.enter('escrita', duration)
    this.planBots(duration)
  }

  private startVoting() {
    const { submissions } = this.s
    this.s.phrases = shuffle(Object.entries(submissions), this.ctx.rng).map(([authorId, { text, at }], i) => ({
      id: `f${i + 1}`, authorId, text, at,
    }))
    if (this.s.phrases.length < 2) return this.showResults()
    const duration = ofRound(VOTE_MS, this.s.round)
    this.enter('votacao', duration)
    this.planBots(duration)
    for (const p of this.s.players)
      if (!p.isBot)
        this.send(p.id, { tipo: 'votacao', frases: anonymous(this.s), suaFraseId: ownPhraseId(this.s, p.id) })
  }

  private showResults() {
    this.s.results = scoreRound(this.s.phrases, this.s.votes)
    for (const r of this.s.results) {
      const author = this.find(r.authorId)
      if (!author) continue
      author.score += r.points
      if (!r.annulled) author.votesReceived += r.votes
      if (r.mostVoted) author.roundsWon++
      this.considerBest(author, r)
    }
    this.enter('resultado', RESULT_MS)
    this.send('all', {
      tipo: 'resultado', frases: this.s.results.map(toResultado), jogadores: this.s.players.map(toJogador),
    })
  }

  /** Empate em votos: mais pontos; persistindo, a que veio antes. */
  private considerBest(author: Player, r: PhraseResult) {
    if (author.isBot || author.blocked || r.annulled || r.votes === 0) return
    const best = this.s.best
    if (best && (best.votes > r.votes || (best.votes === r.votes && best.points >= r.points))) return
    this.s.best = {
      authorId: author.id, nick: author.nick, text: r.text, acronym: this.s.acronym, theme: this.s.theme, votes: r.votes, points: r.points,
    }
  }

  private showPodium() {
    this.s.champions = champions(this.s.players)
    this.enter('podio', PODIUM_MS)
    this.sendPodium()
  }

  private sendPodium() {
    this.send('all', { tipo: 'podio', campeoes: this.s.champions, melhorFrase: toMelhorFrase(this.s), jogadores: this.s.players.map(toJogador) })
  }

  /** Nova partida com as mesmas pessoas e tudo zerado. */
  private restart() {
    const humans = this.s.players.filter((p) => !p.isBot)
    this.start(humans.map((p) => ({ ...newPlayer(p.id, p.nick, false, 1), disconnectedAt: p.disconnectedAt })))
    this.sendPlayers()
  }
}
