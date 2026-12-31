import { DurableObject } from 'cloudflare:workers'
import { MAX_HUMANS } from '@acrotime/game-core'

type Rooms = Record<string, string[]>

/** Salas de amigos em que uma pessoa pode ter lugar ao mesmo tempo. Cada sala aberta gasta a cota do plano. */
const MAX_AMIGOS = 3

/** Nome da sala: "idioma:código" na geral, "idioma:universo:código" nas temáticas. Na de amigos, o código começa com ~. */
export function parseRoomName(name: string): { lang: string; universeId: string | null; amigos: boolean } {
  const fim = name.lastIndexOf(':')
  const [lang, universeId] = name.slice(0, fim).split(':')
  return { lang: lang!, universeId: universeId ?? null, amigos: name[fim + 1] === '~' }
}

/** Quem tem o mesmo link chega à mesma sala. */
export const nomeDaSalaDeAmigos = (lang: string, universeId: string | null, grupo: string) =>
  [lang, universeId, `~${grupo}`].filter(Boolean).join(':')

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
  async assign(userId: string, universeId: string | null = null): Promise<string> {
    // Quem trocou de sala ainda tem lugar guardado na antiga, então só valem as salas do universo pedido.
    const rooms = Object.entries(this.rooms).filter(([name]) => {
      const sala = parseRoomName(name)
      return sala.universeId === universeId && !sala.amigos
    })
    const current = rooms.find(([, ids]) => ids.includes(userId))
    if (current) return current[0]
    const open = rooms
      .filter(([, ids]) => ids.length < MAX_HUMANS)
      .sort(([, a], [, b]) => b.length - a.length)[0]
    const room = open?.[0] ?? [this.ctx.id.name, universeId, crypto.randomUUID()].filter(Boolean).join(':')
    this.rooms[room] = [...(open?.[1] ?? []), userId]
    this.save()
    return room
  }

  /** Reserva o lugar numa sala de amigos. Falso se a pessoa já está em salas demais. */
  async reservar(userId: string, room: string): Promise<boolean> {
    const ids = this.rooms[room] ?? []
    if (ids.includes(userId)) return true
    const outras = Object.entries(this.rooms).filter(([name, ids]) => parseRoomName(name).amigos && ids.includes(userId))
    if (outras.length >= MAX_AMIGOS) return false
    this.rooms[room] = [...ids, userId]
    this.save()
    return true
  }

  /** A sala manda a lista completa de quem tem lugar nela; vazia, ela deixa de existir. */
  async report(room: string, userIds: string[]): Promise<void> {
    if (userIds.length > 0) this.rooms[room] = userIds
    else delete this.rooms[room]
    this.save()
  }

  /** Salas onde a pessoa tem lugar: pode ser mais de uma, se trocou há pouco. */
  async roomsOf(userId: string): Promise<string[]> {
    return Object.entries(this.rooms).filter(([, ids]) => ids.includes(userId)).map(([name]) => name)
  }

  /** Pessoas nas salas abertas de cada universo; a sala geral é a chave vazia. */
  async counts(): Promise<Record<string, number>> {
    const totals: Record<string, number> = {}
    for (const [name, ids] of Object.entries(this.rooms)) {
      const { universeId, amigos } = parseRoomName(name)
      if (amigos) continue
      const key = universeId ?? ''
      totals[key] = (totals[key] ?? 0) + ids.length
    }
    return totals
  }

  private save() {
    void this.ctx.storage.put('salas', this.rooms)
  }
}
