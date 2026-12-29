import { checkNick, getPack } from '@acrotime/game-core'
import { createSession, googleKeys, isUsableSecret, readSession, sessionCookie, verifyGoogleToken } from './auth'
import { findOrCreateUser, getUser, setNick, type User } from './users'

/** Único idioma do MVP. */
const LANG = 'pt-BR'
const pack = getPack(LANG)!

const empty = (status: number) => new Response(null, { status })

/** Navegadores mandam Origin; apps não. Se veio, tem de ser o nosso. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  return origin === null || origin === new URL(req.url).origin
}

/** O campo de texto pedido, ou null se o corpo não for um JSON com ele. */
async function readField(req: Request, field: string): Promise<string | null> {
  try {
    const body = await req.json<Record<string, unknown> | null>()
    const value = body?.[field]
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

async function currentUser(req: Request, env: Env): Promise<User | null> {
  const id = await readSession(req, env.SESSION_SECRET)
  return id ? getUser(env.DB, id) : null
}

async function signIn(req: Request, env: Env, googleSub: string): Promise<Response> {
  if (!isUsableSecret(env.SESSION_SECRET)) {
    console.error('SESSION_SECRET ausente ou com menos de 32 caracteres')
    return empty(500)
  }
  const user = await findOrCreateUser(env.DB, googleSub, Date.now())
  const token = await createSession(user.id, env.SESSION_SECRET)
  return Response.json({ id: user.id, apelido: user.nick }, { headers: { 'set-cookie': sessionCookie(req, token) } })
}

async function googleLogin(req: Request, env: Env): Promise<Response> {
  const credential = await readField(req, 'credential')
  if (credential === null) return empty(400)
  const sub = env.GOOGLE_CLIENT_ID ? await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID, googleKeys) : null
  return sub ? signIn(req, env, sub) : empty(401)
}

async function devLogin(req: Request, env: Env): Promise<Response> {
  if (env.DEV_LOGIN !== '1') return empty(404)
  const name = await readField(req, 'nome')
  return name ? signIn(req, env, `dev:${name}`) : empty(400)
}

async function changeNick(req: Request, env: Env): Promise<Response> {
  const user = await currentUser(req, env)
  if (!user) return empty(401)
  const raw = await readField(req, 'apelido')
  if (raw === null) return empty(400)
  const check = checkNick(raw, pack)
  if (!check.ok) return Response.json({ motivo: check.reason }, { status: 400 })
  await setNick(env.DB, user.id, check.nick)
  return Response.json({ id: user.id, apelido: check.nick })
}

/** Leva a pessoa a uma sala. Se a sala indicada encheu, a Recepção já foi corrigida e indica outra. */
async function enterRoom(req: Request, env: Env): Promise<Response> {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return empty(426)
  if (!sameOrigin(req)) return empty(403)
  const user = await currentUser(req, env)
  if (!user) return empty(401)
  if (user.nick === null) return empty(403)
  const lobby = env.LOBBY.get(env.LOBBY.idFromName(LANG))
  for (let attempt = 0; attempt < 3; attempt++) {
    const name = await lobby.assign(user.id)
    // Cabeçalhos novos: nada do que o cliente mandou chega à sala.
    const headers = { upgrade: 'websocket', 'x-sala': name, 'x-usuario': user.id, 'x-apelido': encodeURIComponent(user.nick) }
    const res = await env.ROOM.get(env.ROOM.idFromName(name)).fetch('https://sala/', { headers })
    if (res.status !== 409) return res
  }
  return empty(503)
}

export default {
  async fetch(req, env): Promise<Response> {
    const route = `${req.method} ${new URL(req.url).pathname}`
    if (req.method !== 'GET' && !sameOrigin(req)) return empty(403)
    switch (route) {
      case 'GET /api/config':
        return Response.json({ googleClientId: env.GOOGLE_CLIENT_ID ?? null, loginDev: env.DEV_LOGIN === '1' })
      case 'POST /auth/google':
        return googleLogin(req, env)
      case 'POST /auth/dev':
        return devLogin(req, env)
      case 'POST /auth/sair':
        return new Response(null, { status: 204, headers: { 'set-cookie': sessionCookie(req, '') } })
      case 'GET /api/eu': {
        const user = await currentUser(req, env)
        return user ? Response.json({ id: user.id, apelido: user.nick }) : empty(401)
      }
      case 'PUT /api/apelido':
        return changeNick(req, env)
      case 'GET /ws':
        return enterRoom(req, env)
      default:
        return empty(404)
    }
  },
} satisfies ExportedHandler<Env>

export { Lobby } from './lobby'
export { Room } from './room'
