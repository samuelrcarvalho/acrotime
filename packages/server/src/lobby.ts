import { DurableObject } from 'cloudflare:workers'
import { MAX_HUMANS } from '@acrotime/game-core'

type Rooms = Record<string, string[]>

/** Recepção: uma por idioma. Sabe quem está em cada sala e indica para onde ir. */
export class Lobby extends DurableObject<Env> {
  private rooms: Rooms = {}

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.rooms = (await ctx.storage.get<Rooms>('salas')) ?? {}
    })
  }

  /** Reserva o lugar na hora, para entradas simultâneas caírem na mesma sala. */
  async assign(userId: string): Promise<string> {
    const current = Object.entries(this.rooms).find(([, ids]) => ids.includes(userId))
    if (current) return current[0]
    const open = Object.entries(this.rooms)
      .filter(([, ids]) => ids.length < MAX_HUMANS)
      .sort(([, a], [, b]) => b.length - a.length)[0]
    const room = open?.[0] ?? `${this.ctx.id.name}:${crypto.randomUUID()}`
    this.rooms[room] = [...(open?.[1] ?? []), userId]
    this.save()
    return room
  }

  /** A sala manda a lista completa de quem tem lugar nela; vazia, ela deixa de existir. */
  async report(room: string, userIds: string[]): Promise<void> {
    if (userIds.length > 0) this.rooms[room] = userIds
    else delete this.rooms[room]
    this.save()
  }

  private save() {
    void this.ctx.storage.put('salas', this.rooms)
  }
}
