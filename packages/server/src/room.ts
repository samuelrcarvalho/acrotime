import { DurableObject } from 'cloudflare:workers'
import {
  getPack, humanIds, MAX_HUMANS, nextWakeAt, parseClientMsg, step,
  type Effect, type GameEvent, type LanguagePack, type MatchState, type ServerMsg,
} from '@acrotime/game-core'
import { parseRoomName } from './lobby'

export const CLOSE_REPLACED = 4001
export const CLOSE_IDLE = 4002

/** Mensagens que cada pessoa pode mandar de uma vez, e em quanto tempo recupera cada uma. */
const BURST = 20
const REFILL_MS = 5_000

/** Tudo que a sala guarda, num único valor: cada gravação custa uma linha. */
interface Saved {
  name: string
  state: MatchState | null
  alarmAt: number | null
}

/** Sala: casca em volta das regras. Recebe eventos, chama step, grava, avisa e agenda. */
export class Room extends DurableObject<Env> {
  private saved: Saved = { name: '', state: null, alarmAt: null }

  /** Folga de cada pessoa, só em memória: a sala só dorme quando ninguém manda nada. */
  private quota = new Map<string, { left: number; at: number }>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.saved = (await ctx.storage.get<Saved>('sala')) ?? this.saved
    })
  }

  /** Chamada só pelo Worker, que já conferiu a sessão e preenche os cabeçalhos x-. */
  async fetch(req: Request): Promise<Response> {
    const userId = req.headers.get('x-usuario')!
    const nick = decodeURIComponent(req.headers.get('x-apelido')!)
    this.saved.name = req.headers.get('x-sala')!

    const present = humanIds(this.saved.state)
    if (!present.includes(userId) && present.length >= MAX_HUMANS) {
      await this.report()
      return new Response(null, { status: 409 })
    }

    for (const old of this.ctx.getWebSockets(userId)) old.close(CLOSE_REPLACED, 'substituida')
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server, [userId])
    await this.apply({ type: 'join', playerId: userId, nick })
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const playerId = this.playerOf(ws)
    if (!this.spend(playerId)) return this.send(ws, { tipo: 'erro', codigo: 'muitas_mensagens' })
    const msg = parseClientMsg(raw)
    if (!msg) return this.send(ws, { tipo: 'erro', codigo: 'mensagem_invalida' })
    if (msg.tipo === 'enviar_frase') await this.apply({ type: 'submit', playerId, text: msg.texto })
    else await this.apply({ type: 'vote', playerId, phraseId: msg.fraseId })
  }

  async webSocketClose(ws: WebSocket) {
    // Completa o aperto de mão do fechamento.
    ws.close(1000)
    await this.gone(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.gone(ws)
  }

  async alarm() {
    // O alarme pode tocar alguns milissegundos antes; ele sempre avança a fase que o agendou.
    const now = Math.max(Date.now(), nextWakeAt(this.saved.state) ?? 0)
    this.saved.alarmAt = null
    await this.apply({ type: 'tick' }, now)
  }

  private playerOf(ws: WebSocket): string {
    return this.ctx.getTags(ws)[0]!
  }

  /** Sem freio, uma pessoa sozinha gastaria as gravações diárias do plano grátis. */
  private spend(playerId: string): boolean {
    const now = Date.now()
    const { left, at } = this.quota.get(playerId) ?? { left: BURST, at: now }
    const available = Math.min(BURST, left + (now - at) / REFILL_MS)
    const allowed = available >= 1
    this.quota.set(playerId, { left: allowed ? available - 1 : available, at: now })
    return allowed
  }

  private async gone(ws: WebSocket) {
    const playerId = this.playerOf(ws)
    const others = this.ctx.getWebSockets(playerId).filter((o) => o !== ws && o.readyState === WebSocket.OPEN)
    if (others.length === 0) await this.apply({ type: 'disconnect', playerId })
  }

  private async apply(event: GameEvent, now = Date.now()) {
    const before = this.saved.state
    // Sala vazia só acorda para alguém entrar; um fechamento atrasado não muda nada.
    if (!before && event.type !== 'join') return
    const { universeId } = parseRoomName(this.saved.name)
    const { state, effects } = step(before, event, { now, rng: Math.random, pack: this.pack(), universeId })
    this.saved.state = state
    if (JSON.stringify(state) !== JSON.stringify(before)) this.persist()
    for (const effect of effects) this.perform(effect)
    if (humanIds(before).join() !== humanIds(state).join()) await this.report()
  }

  private pack(): LanguagePack {
    const pack = getPack(parseRoomName(this.saved.name).lang)
    if (!pack) throw new Error(`idioma desconhecido na sala "${this.saved.name}"`)
    return pack
  }

  private persist() {
    const { storage } = this.ctx
    const wakeAt = nextWakeAt(this.saved.state)
    if (wakeAt === null) {
      this.saved.alarmAt = null
      void storage.deleteAlarm()
      void storage.deleteAll()
      return
    }
    if (wakeAt !== this.saved.alarmAt) {
      this.saved.alarmAt = wakeAt
      void storage.setAlarm(wakeAt)
    }
    void storage.put('sala', this.saved)
  }

  private perform(effect: Effect) {
    if (effect.type === 'kick') {
      for (const ws of this.ctx.getWebSockets(effect.playerId)) ws.close(CLOSE_IDLE, effect.reason)
      return
    }
    const targets = effect.to === 'all' ? this.ctx.getWebSockets() : this.ctx.getWebSockets(effect.to)
    for (const ws of targets) this.send(ws, effect.msg)
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    try {
      ws.send(JSON.stringify(msg))
    } catch {
      // Socket já fechando: webSocketClose cuida da saída.
    }
  }

  private async report() {
    const { name, state } = this.saved
    const { lang } = parseRoomName(name)
    try {
      await this.env.LOBBY.get(this.env.LOBBY.idFromName(lang)).report(name, humanIds(state))
    } catch (error) {
      // O jogo segue; a Recepção se corrige no próximo aviso.
      console.error('falha ao avisar a Recepção', error)
    }
  }
}
