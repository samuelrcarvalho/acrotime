import { env } from 'cloudflare:workers'
import worker from '../src/index'

export const ORIGIN = 'https://acrotime.test'

export async function call(method: string, path: string, opts: { body?: unknown; headers?: HeadersInit; env?: Env; origin?: string } = {}) {
  const req = new Request((opts.origin ?? ORIGIN) + path, {
    method,
    headers: opts.headers,
    body: opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body),
  })
  return worker.fetch(req, opts.env ?? env)
}

export const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!

/** Entra pelo login de desenvolvimento e escolhe o apelido. */
export async function login(name: string, nick = name): Promise<{ cookie: string; userId: string }> {
  const res = await call('POST', '/auth/dev', { body: { nome: name } })
  const cookie = cookieOf(res)
  const { id } = await res.json<{ id: string }>()
  await call('PUT', '/api/apelido', { body: { apelido: nick }, headers: { cookie } })
  return { cookie, userId: id }
}
