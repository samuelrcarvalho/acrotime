import { checkNick, getPack } from '@acrotime/game-core'
import { createSession, googleKeys, isUsableSecret, readSession, sessionCookie, verifyGoogleToken } from './auth'
import { adminApi } from './admin'
import { GERAL, lerCatalogo } from './catalogo'
import { apagarDenunciasAntigas, estaBloqueado } from './moderacao'
import { sitePage } from './site'
import { createGuest, findOrCreateUser, getUser, setNick, type User } from './users'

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

/** Rede de quem chama. Em IPv6 é o /64, porque uma casa troca de endereço à vontade dentro dele. */
function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip
  const groups = ip.split('::')[0]!.split(':')
  return Array.from({ length: 4 }, (_, i) => groups[i] || '0').join(':')
}

/** A Cloudflare sempre informa o endereço; sem ele (testes) não há o que limitar. */
async function overLimit(req: Request, limiter: RateLimit): Promise<boolean> {
  const ip = req.headers.get('cf-connecting-ip')
  return ip !== null && !(await limiter.limit({ key: networkOf(ip) })).success
}

async function currentUser(req: Request, env: Env): Promise<User | null> {
  const id = await readSession(req, env.SESSION_SECRET)
  return id ? getUser(env.DB, id) : null
}

async function signIn(req: Request, env: Env, load: () => Promise<User>): Promise<Response> {
  if (!isUsableSecret(env.SESSION_SECRET)) {
    console.error('SESSION_SECRET ausente ou com menos de 32 caracteres')
    return empty(500)
  }
  const user = await load()
  const token = await createSession(user.id, env.SESSION_SECRET)
  return Response.json({ id: user.id, apelido: user.nick }, { headers: { 'set-cookie': sessionCookie(req, token) } })
}

async function guestLogin(req: Request, env: Env): Promise<Response> {
  const raw = await readField(req, 'apelido')
  if (raw === null) return empty(400)
  const check = checkNick(raw, pack)
  if (!check.ok) return Response.json({ motivo: check.reason }, { status: 400 })
  if (await overLimit(req, env.LIMITE_ENTRADAS)) return empty(429)
  return signIn(req, env, () => createGuest(env.DB, check.nick, Date.now()))
}

async function googleLogin(req: Request, env: Env): Promise<Response> {
  const credential = await readField(req, 'credential')
  if (credential === null) return empty(400)
  const sub = env.GOOGLE_CLIENT_ID ? await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID, googleKeys) : null
  return sub ? signIn(req, env, () => findOrCreateUser(env.DB, sub, Date.now())) : empty(401)
}

async function devLogin(req: Request, env: Env): Promise<Response> {
  if (env.DEV_LOGIN !== '1') return empty(404)
  const name = await readField(req, 'nome')
  return name ? signIn(req, env, () => findOrCreateUser(env.DB, `dev:${name}`, Date.now())) : empty(400)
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

const lobbyOf = (env: Env) => env.LOBBY.get(env.LOBBY.idFromName(LANG))

/** A geral vem primeiro; as temáticas, na ordem do idioma. */
async function listRooms(env: Env): Promise<Response> {
  const [counts, salas] = await Promise.all([lobbyOf(env).counts(), lerCatalogo(env.DB)])
  return Response.json(
    salas.filter((s) => s.ativa).map((s) => ({ id: s.id, nome: s.nome, jogando: counts[s.id === GERAL ? '' : s.id] ?? 0 })))
}

/** Leva a pessoa a uma sala. Se a sala indicada encheu, a Recepção já foi corrigida e indica outra. */
async function enterRoom(req: Request, env: Env): Promise<Response> {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return empty(426)
  if (!sameOrigin(req)) return empty(403)
  if (await overLimit(req, env.LIMITE_CONEXOES)) return empty(429)
  const user = await currentUser(req, env)
  if (!user) return empty(401)
  if (user.nick === null || (await estaBloqueado(env.DB, user.id))) return empty(403)
  // Sala desconhecida ou desligada leva à geral.
  const wanted = new URL(req.url).searchParams.get('sala')
  const salas = await lerCatalogo(env.DB)
  const universeId = salas.find((s) => s.ativa && s.id !== GERAL && s.id === wanted)?.id ?? null
  const lobby = lobbyOf(env)
  for (let attempt = 0; attempt < 3; attempt++) {
    const name = await lobby.assign(user.id, universeId)
    // Cabeçalhos novos: nada do que o cliente mandou chega à sala.
    const headers = { upgrade: 'websocket', 'x-sala': name, 'x-usuario': user.id, 'x-apelido': encodeURIComponent(user.nick) }
    const res = await env.ROOM.get(env.ROOM.idFromName(name)).fetch('https://sala/', { headers })
    if (res.status !== 409) return res
  }
  return empty(503)
}

export default {
  async fetch(req, env): Promise<Response> {
    const { pathname } = new URL(req.url)
    const route = `${req.method} ${pathname}`
    if (req.method !== 'GET' && !sameOrigin(req)) return empty(403)
    if (pathname.startsWith('/api/admin/')) return adminApi(req, env, () => overLimit(req, env.LIMITE_ENTRADAS))
    switch (route) {
      case 'GET /api/config':
        return Response.json({ googleClientId: env.GOOGLE_CLIENT_ID ?? null })
      case 'GET /api/salas':
        return listRooms(env)
      case 'POST /auth/anonimo':
        return guestLogin(req, env)
      case 'POST /auth/google':
        return googleLogin(req, env)
      case 'POST /auth/dev':
        return devLogin(req, env)
      case 'POST /auth/sair':
        return new Response(null, { status: 204, headers: { 'set-cookie': sessionCookie(req, '') } })
      case 'GET /api/eu': {
        const user = await currentUser(req, env)
        if (!user) return empty(401)
        const bloqueado = await estaBloqueado(env.DB, user.id)
        return Response.json({ id: user.id, apelido: user.nick, ...(bloqueado && { bloqueado }) })
      }
      case 'PUT /api/apelido':
        return changeNick(req, env)
      case 'GET /ws':
        return enterRoom(req, env)
      default:
        return /^\/(api|auth|ws)(\/|$)/.test(pathname) ? empty(404) : sitePage(req, await lerCatalogo(env.DB))
    }
  },

  /** Uma vez por dia. */
  async scheduled(_event, env) {
    await apagarDenunciasAntigas(env.DB, Date.now())
  },
} satisfies ExportedHandler<Env>

export { Lobby } from './lobby'
export { Room } from './room'
