import { checkNick, getPack } from '@acrotime/game-core'
import { createSession, googleKeys, isUsableSecret, readSession, sessionCookie, verifyGoogleToken } from './auth'
import { adminApi } from './admin'
import { GERAL, lerCatalogo, pacoteDe } from './catalogo'
import { diaApi, limparDias } from './dia'
import { apagarDenunciasAntigas, estaBloqueado } from './moderacao'
import { sitePage } from './site'
import { nomeDaSalaDeAmigos } from './lobby'
import { CLOSE_FULL } from './room'
import { simboloDe } from './site/salas'
import {
  aceitarTermos, apagarContasVazias, apagarUsuario, cancelarSessoes, createGuest, entrarComGoogle, getUser, lerConta, lerEmail, setNick, type User,
} from './users'

/** Único idioma do MVP. */
const LANG = 'pt-BR'
const pack = getPack(LANG)!

const empty = (status: number) => new Response(null, { status })

/** Navegadores mandam Origin; apps não. Se veio, tem de ser o nosso. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  return origin === null || origin === new URL(req.url).origin
}

/** O corpo, vazio se não for um JSON. */
async function readBody(req: Request): Promise<Record<string, unknown>> {
  return (await req.json<Record<string, unknown> | null>().catch(() => null)) ?? {}
}

/** O campo de texto pedido, ou null se o corpo não for um JSON com ele. */
async function readField(req: Request, field: string): Promise<string | null> {
  const value = (await readBody(req))[field]
  return typeof value === 'string' ? value : null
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

/** A pessoa e quando ela entrou, se a sessão ainda vale. */
async function currentSession(req: Request, env: Env): Promise<{ user: User; inicio: number } | null> {
  const session = await readSession(req, env.SESSION_SECRET)
  const user = session && (await getUser(env.DB, session.userId))
  return user && user.versao === session.versao ? { user, inicio: session.inicio } : null
}

const currentUser = async (req: Request, env: Env): Promise<User | null> => (await currentSession(req, env))?.user ?? null

/** Fecha o jogo aberto em outras abas. Se falhar, a pessoa sai quando a conexão cair, porque a sessão já não vale. */
async function closeGames(env: Env, userId: string): Promise<void> {
  try {
    const rooms = await lobbyOf(env).roomsOf(userId)
    await Promise.all(rooms.map((name) => env.ROOM.get(env.ROOM.idFromName(name)).signOut(userId)))
  } catch (error) {
    console.error('falha ao fechar o jogo de quem saiu', error)
  }
}

async function signIn(req: Request, env: Env, load: () => Promise<User>, inicio?: number): Promise<Response> {
  if (!isUsableSecret(env.SESSION_SECRET)) {
    console.error('SESSION_SECRET ausente ou com menos de 32 caracteres')
    return empty(500)
  }
  const user = await load()
  const [token, bloqueado] = await Promise.all([createSession(user.id, env.SESSION_SECRET, { versao: user.versao, inicio }), estaBloqueado(env.DB, user.id)])
  return Response.json(
    { id: user.id, apelido: user.nick, ...(bloqueado && { bloqueado }), ...(user.termos === null && { aceitar: true }) },
    { headers: { 'set-cookie': sessionCookie(req, token) } })
}

async function guestLogin(req: Request, env: Env): Promise<Response> {
  const { apelido, email: informado = '', termos } = await readBody(req)
  if (typeof apelido !== 'string') return empty(400)
  const check = checkNick(apelido, pack)
  if (!check.ok) return Response.json({ motivo: check.reason }, { status: 400 })
  // O e-mail é opcional. Repetido, cria outra pessoa: sem confirmação, ele não prova quem é.
  const semEmail = typeof informado === 'string' && informado.trim() === ''
  const email = typeof informado === 'string' ? lerEmail(informado) : null
  if (!semEmail && !email) return Response.json({ motivo: 'email' }, { status: 400 })
  if (await overLimit(req, env.LIMITE_ENTRADAS)) return empty(429)
  return signIn(req, env, () => createGuest(env.DB, check.nick, email, termos === true, Date.now()))
}

/** `sub` já conferido. Quem jogava sem conta neste aparelho leva o nome, ou passa para a conta que já tinha. */
function accountLogin(req: Request, env: Env, sub: string): Promise<Response> {
  return signIn(req, env, async () => {
    const before = await currentUser(req, env)
    const user = await entrarComGoogle(env.DB, sub, before, Date.now())
    if (before) await closeGames(env, before.id)
    return user
  })
}

async function googleLogin(req: Request, env: Env): Promise<Response> {
  const credential = await readField(req, 'credential')
  if (credential === null) return empty(400)
  if (await overLimit(req, env.LIMITE_ENTRADAS)) return empty(429)
  const sub = env.GOOGLE_CLIENT_ID ? await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID, googleKeys) : null
  return sub ? accountLogin(req, env, sub) : empty(401)
}

/** Faz as vezes da conta Google, pelo mesmo caminho. */
async function devLogin(req: Request, env: Env): Promise<Response> {
  if (env.DEV_LOGIN !== '1') return empty(404)
  const name = await readField(req, 'nome')
  return name ? accountLogin(req, env, `dev:${name}`) : empty(400)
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
    salas.filter((s) => s.ativa).map((s) => ({ id: s.id, nome: s.nome, simbolo: simboloDe(s.id), jogando: counts[s.id === GERAL ? '' : s.id] ?? 0 })))
}

/** O navegador não mostra ao jogo o motivo de uma conexão recusada; o de uma fechada, sim. */
function salaCheia(): Response {
  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  server.close(CLOSE_FULL, 'cheia')
  return new Response(null, { status: 101, webSocket: client })
}

/** Leva a pessoa a uma sala: a do link, se ela veio por um convite, ou uma aberta. Se a sala indicada encheu, a Recepção já foi corrigida e indica outra. */
async function enterRoom(req: Request, env: Env): Promise<Response> {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return empty(426)
  if (!sameOrigin(req)) return empty(403)
  if (await overLimit(req, env.LIMITE_CONEXOES)) return empty(429)
  const busca = new URL(req.url).searchParams
  const grupo = busca.get('grupo')
  // Convite estragado não pode levar a uma sala com estranhos.
  if (grupo !== null && !/^[a-z0-9]{10}$/.test(grupo)) return empty(400)
  const user = await currentUser(req, env)
  if (!user) return empty(401)
  if (user.nick === null || user.termos === null || (await estaBloqueado(env.DB, user.id))) return empty(403)
  // Sala desconhecida ou desligada leva à geral.
  const wanted = busca.get('sala')
  const salas = await lerCatalogo(env.DB)
  const universeId = salas.find((s) => s.ativa && s.id !== GERAL && s.id === wanted)?.id ?? null
  const lobby = lobbyOf(env)
  for (let attempt = 0; attempt < 3; attempt++) {
    const name = grupo === null ? await lobby.assign(user.id, universeId) : nomeDaSalaDeAmigos(LANG, universeId, grupo)
    if (grupo !== null && !(await lobby.reservar(user.id, name))) return empty(429)
    // Cabeçalhos novos: nada do que o cliente mandou chega à sala.
    const headers = { upgrade: 'websocket', 'x-sala': name, 'x-usuario': user.id, 'x-versao': String(user.versao), 'x-apelido': encodeURIComponent(user.nick) }
    const res = await env.ROOM.get(env.ROOM.idFromName(name)).fetch('https://sala/', { headers })
    if (res.status !== 409) return res
    if (grupo !== null) return salaCheia()
  }
  return empty(503)
}

export default {
  async fetch(req, env): Promise<Response> {
    const { pathname } = new URL(req.url)
    const route = `${req.method} ${pathname}`
    if (req.method !== 'GET' && !sameOrigin(req)) return empty(403)
    if (pathname.startsWith('/api/admin/')) return adminApi(req, env, () => overLimit(req, env.LIMITE_ENTRADAS))
    if (/^\/api\/dia(\/|$)/.test(pathname)) {
      const user = await currentUser(req, env)
      const [salas, bloqueado, body] = await Promise.all([lerCatalogo(env.DB), user !== null && estaBloqueado(env.DB, user.id), req.method === 'GET' ? {} : readBody(req)])
      return diaApi(route, env.DB, pacoteDe(salas), body, { user, bloqueado, limitado: () => overLimit(req, env.LIMITE_DIA) })
    }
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
      case 'POST /auth/sair': {
        const user = await currentUser(req, env)
        if (user) {
          await cancelarSessoes(env.DB, user.id)
          await closeGames(env, user.id)
        }
        return new Response(null, { status: 204, headers: { 'set-cookie': sessionCookie(req, '') } })
      }
      case 'GET /api/eu': {
        const session = await currentSession(req, env)
        if (!session) return empty(401)
        // Renova a sessão: quem volta de vez em quando não perde o cadastro deste aparelho.
        return signIn(req, env, async () => session.user, session.inicio)
      }
      case 'GET /api/conta': {
        const user = await currentUser(req, env)
        return user ? Response.json(await lerConta(env.DB, user)) : empty(401)
      }
      case 'DELETE /api/conta': {
        const user = await currentUser(req, env)
        if (!user) return empty(401)
        await apagarUsuario(env.DB, user.id, Date.now())
        await closeGames(env, user.id)
        return new Response(null, { status: 204, headers: { 'set-cookie': sessionCookie(req, '') } })
      }
      case 'POST /api/termos': {
        const user = await currentUser(req, env)
        if (!user) return empty(401)
        await aceitarTermos(env.DB, user.id, Date.now())
        return empty(204)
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
    await apagarContasVazias(env.DB, Date.now())
    await limparDias(env.DB, Date.now())
  },
} satisfies ExportedHandler<Env>

export { Lobby } from './lobby'
export { Room } from './room'
