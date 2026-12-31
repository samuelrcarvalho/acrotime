import { DurableObject } from 'cloudflare:workers'
import {
  CHAT_HISTORY, checkChat, getPack, humanIds, MAX_HUMANS, nextWakeAt, parseClientMsg, step,
  type Effect, type GameEvent, type LanguagePack, type ClientMsg, type MatchState, type MensagemConversa, type ServerMsg,
} from '@acrotime/game-core'
import { GERAL, lerCatalogo, pacoteDe } from './catalogo'
import { contarPartida } from './contagem'
import { parseRoomName } from './lobby'
import { guardarDenuncia, quaisBloqueados } from './moderacao'
import { versoesDe } from './users'

export const CLOSE_REPLACED = 4001
export const CLOSE_IDLE = 4002
export const CLOSE_BLOCKED = 4003
/** Saiu, apagou a conta ou trocou de conta em outra aba. */
export const CLOSE_SIGNED_OUT = 4004
/** A sala de amigos está cheia. */
export const CLOSE_FULL = 4005

/** Mensagens que cada pessoa pode mandar de uma vez, e em quanto tempo recupera cada uma. */
const BURST = 20
const REFILL_MS = 5_000
/** O mesmo para a conversa, numa folga à parte: papo não pode custar a frase. */
const CHAT_BURST = 5
const CHAT_REFILL_MS = 3_000
const REPORT_BURST = 5
const REPORT_REFILL_MS = 60_000

const packPadrao = getPack('pt-BR')!

/** Tudo que a sala guarda, num único valor: cada gravação custa uma linha. */
interface Saved {
  name: string
  state: MatchState | null
  alarmAt: number | null
  /** Últimas mensagens. Vão junto na próxima gravação da partida, para a conversa não gastar a cota. */
  chat: MensagemConversa[]
}

/** Sala: casca em volta das regras. Recebe eventos, chama step, grava, avisa e agenda. */
export class Room extends DurableObject<Env> {
  private saved: Saved = { name: '', state: null, alarmAt: null, chat: [] }

  /** Temas e salas do momento. Só muda na entrada de alguém e na troca de fase, que é quando se sorteia tema. */
  private pack: LanguagePack | null = null

  /** Folga de cada pessoa, só em memória: a sala só dorme quando ninguém manda nada. */
  private quota = new Map<string, { left: number; at: number }>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.saved = { ...this.saved, ...(await ctx.storage.get<Saved>('sala')) }
    })
  }

  /** Chamada só pelo Worker, que já conferiu a sessão e preenche os cabeçalhos x-. */
  async fetch(req: Request): Promise<Response> {
    const userId = req.headers.get('x-usuario')!
    const nick = decodeURIComponent(req.headers.get('x-apelido')!)
    this.saved.name = req.headers.get('x-sala')!
    this.pack = pacoteDe(await lerCatalogo(this.env.DB))

    const present = humanIds(this.saved.state)
    if (!present.includes(userId) && present.length >= MAX_HUMANS) {
      await this.report()
      return new Response(null, { status: 409 })
    }

    for (const old of this.ctx.getWebSockets(userId)) old.close(CLOSE_REPLACED, 'substituida')
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server, [userId])
    server.serializeAttachment(Number(req.headers.get('x-versao')))
    await this.apply({ type: 'join', playerId: userId, nick })
    if (this.saved.chat.length > 0) this.send(server, { tipo: 'conversa', mensagens: this.saved.chat, anteriores: true })
    // De novo, já com a conexão aceita: um bloqueio ou uma saída no meio da entrada não escapa.
    await this.evict([userId])
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    // Um cliente alterado pode continuar mandando depois de ser desligado.
    if (ws.readyState !== WebSocket.OPEN) return
    const playerId = this.playerOf(ws)
    const msg = parseClientMsg(raw)
    if (msg?.tipo === 'conversar') return this.talk(ws, playerId, msg.texto)
    if (msg?.tipo === 'denunciar') return this.reportPlayer(ws, playerId, msg)
    if (!this.spend(playerId, BURST, REFILL_MS)) return this.send(ws, { tipo: 'erro', codigo: 'muitas_mensagens' })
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
    this.pack = pacoteDe(await lerCatalogo(this.env.DB))
    // O alarme pode tocar alguns milissegundos antes; ele sempre avança a fase que o agendou.
    const now = Math.max(Date.now(), nextWakeAt(this.saved.state) ?? 0)
    this.saved.alarmAt = null
    // O autor da frase da partida pode já ter saído da sala.
    const autor = this.saved.state?.best?.authorId
    await this.evict([...new Set([...humanIds(this.saved.state), ...(autor ? [autor] : [])])])
    await this.apply({ type: 'tick' }, now)
  }

  private playerOf(ws: WebSocket): string {
    return this.ctx.getTags(ws)[0]!
  }

  /** Sem freio, uma pessoa sozinha gastaria as gravações diárias do plano grátis. */
  private spend(key: string, burst: number, refillMs: number): boolean {
    const now = Date.now()
    const { left, at } = this.quota.get(key) ?? { left: burst, at: now }
    const available = Math.min(burst, left + (now - at) / refillMs)
    const allowed = available >= 1
    this.quota.set(key, { left: allowed ? available - 1 : available, at: now })
    return allowed
  }

  /** Na votação a conversa para: senão alguém conta qual frase é a sua. */
  private talk(ws: WebSocket, playerId: string, raw: string) {
    const refuse = (motivo: Extract<ServerMsg, { tipo: 'conversa_recusada' }>['motivo']) =>
      this.send(ws, { tipo: 'conversa_recusada', motivo })
    if (!this.spend(`conversa:${playerId}`, CHAT_BURST, CHAT_REFILL_MS)) return refuse('muitas')
    const author = this.saved.state?.players.find((p) => p.id === playerId)
    if (!author || this.saved.state?.phase === 'votacao') return refuse('pausa')
    const check = checkChat(raw, this.currentPack())
    if (!check.ok) return refuse(check.reason)
    const msg = { id: crypto.randomUUID(), autorId: playerId, apelido: author.nick, texto: check.text }
    this.saved.chat = [...this.saved.chat, msg].slice(-CHAT_HISTORY)
    for (const to of this.ctx.getWebSockets()) this.send(to, { tipo: 'conversa', mensagens: [msg] })
  }

  /** A conversa que vai na denúncia é a que a sala tem, não a que o denunciante diz ter visto. */
  private async reportPlayer(ws: WebSocket, playerId: string, msg: Extract<ClientMsg, { tipo: 'denunciar' }>) {
    if (!this.spend(`denuncia:${playerId}`, REPORT_BURST, REPORT_REFILL_MS)) return this.send(ws, { tipo: 'erro', codigo: 'muitas_mensagens' })
    const { chat, state, name } = this.saved
    const apelido =
      chat.findLast((m) => m.autorId === msg.jogadorId)?.apelido ??
      state?.players.find((p) => p.id === msg.jogadorId && !p.isBot)?.nick ??
      (state?.best?.authorId === msg.jogadorId ? state.best.nick : undefined)
    if (!apelido || msg.jogadorId === playerId) return this.send(ws, { tipo: 'erro', codigo: 'denuncia_invalida' })
    // As frases da pessoa vão junto: a denúncia pode ser por causa de uma delas.
    const textos = [...(state?.previousPhrases ?? []), ...(state?.phrases ?? [])].filter((p) => p.authorId === msg.jogadorId).map((p) => p.text)
    if (state?.best?.authorId === msg.jogadorId) textos.push(state.best.text)
    const frases = [...new Set(textos)].map((texto, i) => ({ id: `frase-${i}`, autorId: msg.jogadorId, apelido, texto: `Frase na partida: ${texto}` }))
    try {
      await guardarDenuncia(this.env.DB, {
        sala: parseRoomName(name).universeId ?? GERAL, denuncianteId: playerId, denunciadoId: msg.jogadorId, apelido, motivo: msg.motivo, conversa: [...chat, ...frases],
      }, Date.now())
    } catch (error) {
      console.error('falha ao guardar a denúncia', error)
      return this.send(ws, { tipo: 'erro', codigo: 'denuncia_falhou' })
    }
    this.send(ws, { tipo: 'denuncia_recebida', jogadorId: msg.jogadorId })
  }

  /** Chamada pela administração. As mensagens da pessoa também saem do histórico. */
  async block(userId: string): Promise<void> {
    this.saved.chat = this.saved.chat.filter((m) => m.autorId !== userId)
    await this.leave(userId, CLOSE_BLOCKED, 'block')
  }

  /** As mensagens ficam: alguém ainda pode denunciá-las. */
  async signOut(userId: string): Promise<void> {
    await this.leave(userId, CLOSE_SIGNED_OUT)
  }

  private async leave(userId: string, code: number, type: 'disconnect' | 'block' = 'disconnect') {
    for (const ws of this.ctx.getWebSockets(userId)) ws.close(code)
    await this.apply({ type, playerId: userId })
  }

  /** Tira quem foi bloqueado e quem tem a sessão cancelada, das pessoas indicadas. */
  private async evict(ids: string[]) {
    try {
      const [blocked, versions] = await Promise.all([quaisBloqueados(this.env.DB, ids), versoesDe(this.env.DB, ids)])
      for (const id of ids) {
        if (blocked.includes(id)) await this.block(id)
        else if (this.ctx.getWebSockets(id).some((ws) => ws.readyState === WebSocket.OPEN && ws.deserializeAttachment() !== versions.get(id))) {
          await this.signOut(id)
        }
      }
    } catch (error) {
      // O jogo segue; a próxima troca de fase confere de novo.
      console.error('falha ao conferir quem pode ficar', error)
    }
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
    const { universeId, amigos } = parseRoomName(this.saved.name)
    const { state, effects } = step(before, event, { now, rng: Math.random, pack: this.currentPack(), universeId })
    this.saved.state = state
    if (JSON.stringify(state) !== JSON.stringify(before)) this.persist()
    for (const effect of effects) this.perform(effect)
    if (humanIds(before).join() !== humanIds(state).join()) await this.report()
    if (state?.phase === 'podio' && before?.phase !== 'podio') {
      await contarPartida(this.env.DB, state, amigos, now).catch((error) => console.error('falha ao contar a partida', error))
    }
  }

  /** Sala que acordou com uma mensagem ainda não leu o catálogo: até a próxima fase, vale o que veio com o jogo. */
  private currentPack(): LanguagePack {
    return this.pack ?? packPadrao
  }

  private persist() {
    const { storage } = this.ctx
    const wakeAt = nextWakeAt(this.saved.state)
    if (wakeAt === null) {
      this.saved.alarmAt = null
      this.saved.chat = []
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
