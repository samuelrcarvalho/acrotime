import { jwtVerify, SignJWT, type JWTVerifyGetKey } from 'jose'
import { googleClaims, googleKeys, isUsableSecret } from './auth'
import { lerSemCache, salvarSala } from './catalogo'
import { lerMovimento } from './contagem'
import { decidirFrase, frasesDenunciadas } from './dia'
import { arquivar, bloqueados, bloquear, bloquearAutor, denunciasAbertas, desbloquear } from './moderacao'

const COOKIE = 'admin'
const HORAS = 12
/** Separa este cookie da sessão de jogador, assinada com o mesmo segredo. */
const AUDIENCE = 'acrotime-admin'

const empty = (status: number) => new Response(null, { status })
const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } })

/** O e-mail, se está na lista do segredo ADMIN_EMAILS. Sem lista, ninguém entra. */
function naLista(email: unknown, env: Env): string | null {
  if (typeof email !== 'string') return null
  const wanted = email.trim().toLowerCase()
  const lista = (env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
  return lista.includes(wanted) ? wanted : null
}

export async function adminFromGoogle(credential: string, env: Env, getKey: JWTVerifyGetKey): Promise<string | null> {
  if (!env.ADMIN_GOOGLE_CLIENT_ID) return null
  const claims = await googleClaims(credential, env.ADMIN_GOOGLE_CLIENT_ID, getKey)
  return claims?.email_verified === true ? naLista(claims.email, env) : null
}

const cookie = (req: Request, token: string) =>
  `${COOKIE}=${token}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${token ? HORAS * 3600 : 0}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`

/** Confere a lista a cada pedido: tirar alguém dela vale na hora. */
async function adminOf(req: Request, env: Env): Promise<string | null> {
  const token = req.headers.get('cookie')?.match(/(?:^|;\s*)admin=([^;]+)/)?.[1]
  if (!token || !isUsableSecret(env.SESSION_SECRET)) return null
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.SESSION_SECRET), {
      algorithms: ['HS256'], audience: AUDIENCE, requiredClaims: ['exp', 'sub'],
    })
    return naLista(payload.sub, env)
  } catch {
    return null
  }
}

async function entrar(req: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  if (!isUsableSecret(env.SESSION_SECRET)) return empty(500)
  let email: string | null
  if (typeof body.credential === 'string') email = await adminFromGoogle(body.credential, env, googleKeys)
  else if (env.DEV_LOGIN === '1' && typeof body.dev === 'string') email = naLista(body.dev, env)
  else return empty(400)
  if (!email) return empty(403)
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' }).setSubject(email).setAudience(AUDIENCE).setIssuedAt().setExpirationTime(`${HORAS}h`)
    .sign(new TextEncoder().encode(env.SESSION_SECRET))
  return json({ email }, 200, { 'set-cookie': cookie(req, token) })
}

const LANG = 'pt-BR'

/** Fecha a conexão de quem foi bloqueado, em qualquer sala. Se falhar, a sala tira a pessoa na próxima troca de fase. */
async function tirarDoJogo(env: Env, usuarioId: string): Promise<void> {
  try {
    const nomes = await env.LOBBY.get(env.LOBBY.idFromName(LANG)).roomsOf(usuarioId)
    const saidas = await Promise.allSettled(nomes.map((nome) => env.ROOM.get(env.ROOM.idFromName(nome)).block(usuarioId)))
    for (const s of saidas) if (s.status === 'rejected') throw s.reason
  } catch (error) {
    console.error('falha ao retirar a pessoa bloqueada', error)
  }
}

/** Tudo em /api/admin/. Quem chama já recusou escrita vinda de outro site. */
export async function adminApi(req: Request, env: Env, overLimit: () => Promise<boolean>): Promise<Response> {
  const route = `${req.method} ${new URL(req.url).pathname.slice('/api/admin/'.length)}`
  if (route === 'GET config') return json({ googleClientId: env.ADMIN_GOOGLE_CLIENT_ID ?? null, dev: env.DEV_LOGIN === '1' })
  if (route === 'POST sair') return new Response(null, { status: 204, headers: { 'set-cookie': cookie(req, '') } })

  let body: Record<string, unknown> = {}
  if (req.method !== 'GET') {
    const parsed = await req.json().catch(() => null)
    if (typeof parsed === 'object' && parsed !== null) body = parsed as Record<string, unknown>
  }
  if (route === 'POST entrar') return (await overLimit()) ? empty(429) : entrar(req, env, body)

  const email = await adminOf(req, env)
  if (!email) return empty(401)
  const agora = Date.now()
  switch (route) {
    case 'GET painel': {
      const [denuncias, bloqueios, salas, movimento, frases] = await Promise.all([denunciasAbertas(env.DB), bloqueados(env.DB), lerSemCache(env.DB), lerMovimento(env.DB), frasesDenunciadas(env.DB)])
      return json({ email, denuncias, bloqueios, salas, movimento, frases })
    }
    case 'POST denuncias': {
      if (typeof body.id !== 'string' || (body.acao !== 'arquivar' && body.acao !== 'bloquear')) return empty(400)
      if (body.acao === 'arquivar') return empty((await arquivar(env.DB, body.id, email, agora)) ? 204 : 404)
      const alvo = await bloquear(env.DB, body.id, email, agora)
      if (!alvo) return empty(404)
      await tirarDoJogo(env, alvo)
      return empty(204)
    }
    case 'POST frases': {
      const { id, acao } = body
      if (typeof id !== 'string' || (acao !== 'liberar' && acao !== 'remover' && acao !== 'bloquear')) return empty(400)
      const autor = await decidirFrase(env.DB, id, acao === 'liberar' ? 'liberada' : 'removida')
      if (!autor) return empty(404)
      if (acao === 'bloquear') {
        await bloquearAutor(env.DB, autor, email, agora)
        await tirarDoJogo(env, autor)
      }
      return empty(204)
    }
    case 'POST desbloquear':
      if (typeof body.usuarioId !== 'string') return empty(400)
      await desbloquear(env.DB, body.usuarioId)
      return empty(204)
    case 'PUT salas': {
      const r = await salvarSala(env.DB, body, email, agora)
      return r.ok ? json({ id: r.id, versao: r.versao }) : json({ motivo: r.motivo }, r.status)
    }
    default:
      return empty(404)
  }
}
