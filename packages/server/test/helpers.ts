import { env } from 'cloudflare:workers'
import type { ClientMsg, ServerMsg } from '@acrotime/game-core'
import worker from '../src/index'

export const ORIGIN = 'https://acrotime.test'

export async function call(method: string, path: string, opts: { body?: unknown; headers?: HeadersInit; env?: Env; origin?: string } = {}) {
  const req = new Request((opts.origin ?? ORIGIN) + path, {
    method,
    headers: opts.headers,
    body: opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body),
  })
  return worker.fetch(req as Parameters<typeof worker.fetch>[0], opts.env ?? env)
}

export const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!

/** Entra pelo login de desenvolvimento e escolhe o apelido. */
export async function login(name: string, nick = name): Promise<{ cookie: string; userId: string }> {
  const res = await call('POST', '/auth/dev', { body: { nome: name } })
  const cookie = cookieOf(res)
  const { id } = await res.json<{ id: string }>()
  await call('PUT', '/api/apelido', { body: { apelido: nick }, headers: { cookie } })
  await call('POST', '/api/termos', { headers: { cookie } })
  return { cookie, userId: id }
}

/** Conexão de teste que guarda as mensagens até alguém pedir. */
export class TestSocket {
  private queue: ServerMsg[] = []
  private waiting: (() => void)[] = []
  readonly closed: Promise<number>

  constructor(private ws: WebSocket) {
    this.closed = new Promise((resolve) => ws.addEventListener('close', (e) => resolve(e.code)))
    ws.addEventListener('message', (e) => {
      this.queue.push(JSON.parse(e.data as string))
      for (const wake of this.waiting.splice(0)) wake()
    })
    ws.accept()
  }

  /** Próxima mensagem do tipo; descarta as anteriores. */
  async next<T extends ServerMsg['tipo']>(tipo: T): Promise<Extract<ServerMsg, { tipo: T }>> {
    for (;;) {
      while (this.queue.length > 0) {
        const msg = this.queue.shift()!
        if (msg.tipo === tipo) return msg as Extract<ServerMsg, { tipo: T }>
      }
      await new Promise<void>((resolve) => this.waiting.push(resolve))
    }
  }

  raw = (data: string | ArrayBuffer) => this.ws.send(data)
  send = (msg: ClientMsg) => this.raw(JSON.stringify(msg))
  close = () => this.ws.close(1000)
}

export const openSocket = (headers: Record<string, string>, sala?: string) =>
  call('GET', sala ? `/ws?sala=${sala}` : '/ws', { headers: { upgrade: 'websocket', ...headers } })

export async function connect(cookie: string, sala?: string): Promise<TestSocket> {
  const res = await openSocket({ cookie }, sala)
  if (!res.webSocket) throw new Error(`conexão recusada: ${res.status}`)
  return new TestSocket(res.webSocket)
}
