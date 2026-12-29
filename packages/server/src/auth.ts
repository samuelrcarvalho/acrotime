import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from 'jose'

const COOKIE = 'sessao'
const SESSION_SECONDS = 30 * 24 * 60 * 60
const MIN_SECRET = 32

export const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))

/** Devolve o identificador do usuário no Google, ou null se o token não serve. */
export async function verifyGoogleToken(token: string, clientId: string, getKey: JWTVerifyGetKey): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, getKey, {
      algorithms: ['RS256'],
      audience: clientId,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      requiredClaims: ['exp', 'sub'],
    })
    return payload.sub ?? null
  } catch {
    return null
  }
}

/** Segredo ausente ou curto impede qualquer sessão de ser criada ou aceita. */
export const isUsableSecret = (secret: string | undefined): secret is string =>
  secret !== undefined && secret.length >= MIN_SECRET

const keyOf = (secret: string) => new TextEncoder().encode(secret)

export function createSession(userId: string, secret: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(keyOf(secret))
}

export async function readSession(req: Request, secret: string | undefined): Promise<string | null> {
  if (!isUsableSecret(secret)) return null
  const token =
    req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1] ??
    req.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1]
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, keyOf(secret), { algorithms: ['HS256'], requiredClaims: ['exp', 'sub'] })
    return payload.sub ?? null
  } catch {
    return null
  }
}

/** Token vazio apaga o cookie. */
export function sessionCookie(req: Request, token: string): string {
  // Sem Secure em http para o login funcionar em localhost em qualquer navegador.
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : ''
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_SECONDS : 0}${secure}`
}
