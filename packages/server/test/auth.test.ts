import { env } from 'cloudflare:workers'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { beforeAll, describe, expect, test } from 'vitest'
import { createSession, verifyGoogleToken } from '../src/auth'
import { call, cookieOf, login, ORIGIN } from './helpers'

const CLIENT = 'cliente-teste'
const SECRET = env.SESSION_SECRET!

describe('verifyGoogleToken', () => {
  let keys: CryptoKeyPair
  let other: CryptoKeyPair
  let getKey: ReturnType<typeof createLocalJWKSet>

  beforeAll(async () => {
    keys = (await generateKeyPair('RS256')) as CryptoKeyPair
    other = (await generateKeyPair('RS256')) as CryptoKeyPair
    getKey = createLocalJWKSet({ keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'k1', alg: 'RS256' }] })
  })

  const token = (o: { iss?: string; aud?: string; exp?: string; key?: CryptoKey } = {}) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('google-123')
      .setIssuer(o.iss ?? 'https://accounts.google.com')
      .setAudience(o.aud ?? CLIENT)
      .setIssuedAt()
      .setExpirationTime(o.exp ?? '1h')
      .sign(o.key ?? keys.privateKey)

  test.each(['https://accounts.google.com', 'accounts.google.com'])('aceita emissor %s', async (iss) =>
    expect(await verifyGoogleToken(await token({ iss }), CLIENT, getKey)).toBe('google-123'))

  test('recusa audiência, emissor, validade, chave e texto errados', async () => {
    const bad = [
      await token({ aud: 'outro' }),
      await token({ iss: 'https://mal.example' }),
      await token({ exp: '-1h' }),
      await token({ key: other.privateKey }),
      'qualquer coisa',
    ]
    for (const t of bad) expect(await verifyGoogleToken(t, CLIENT, getKey)).toBeNull()
  })
})

test('/auth/google recusa token inválido sem criar sessão', async () => {
  const res = await call('POST', '/auth/google', { body: { credential: 'x' } })
  expect(res.status).toBe(401)
  expect(res.headers.get('set-cookie')).toBeNull()
})

describe('entrada só com o nome', () => {
  const entrar = (apelido: unknown, opts: { ip?: string; env?: Env } = {}) =>
    call('POST', '/auth/anonimo', { body: { apelido }, env: opts.env, headers: opts.ip ? { 'cf-connecting-ip': opts.ip } : {} })

  test('cria a sessão já com o nome', async () => {
    const res = await entrar(' João 😀 ')
    expect(res.status).toBe(200)
    const user = await res.json()
    expect(user).toMatchObject({ apelido: 'João 😀' })
    expect(await (await call('GET', '/api/eu', { headers: { cookie: cookieOf(res) } })).json()).toEqual(user)
  })

  test('nomes iguais são pessoas diferentes', async () => {
    const [a, b] = await Promise.all([entrar('Ana'), entrar('Ana')])
    expect((await a.json<{ id: string }>()).id).not.toBe((await b.json<{ id: string }>()).id)
  })

  test('nome recusado diz o motivo e não cria sessão', async () => {
    const res = await entrar('ab')
    expect([res.status, await res.json()]).toEqual([400, { motivo: 'tamanho' }])
    expect(res.headers.get('set-cookie')).toBeNull()
    expect((await entrar(1)).status).toBe(400)
  })

  test('sem segredo não emite sessão', async () =>
    expect((await entrar('Ana', { env: { ...env, SESSION_SECRET: undefined } })).status).toBe(500))

  test('freia entradas em massa da mesma rede, sem atingir as outras', async () => {
    const seguidas = async (ip: (i: number) => string) => {
      const status: number[] = []
      for (let i = 0; i < 60; i++) status.push((await entrar('Ana', { ip: ip(i) })).status)
      return status
    }
    const v4 = await seguidas(() => '203.0.113.7')
    expect(v4.slice(0, 20)).toEqual(Array(20).fill(200))
    expect(v4).toContain(429)
    // Em IPv6 uma casa inteira troca de endereço à vontade dentro do mesmo /64.
    expect(await seguidas((i) => `2001:db8::${i + 1}`)).toContain(429)
    expect((await entrar('Ana', { ip: '203.0.113.8' })).status).toBe(200)
  })
})

describe('login de desenvolvimento', () => {
  test('mesmo nome é o mesmo usuário', async () => {
    const a = await login('mesmo')
    const b = await login('mesmo')
    const c = await login('outro')
    expect(a.userId).toBe(b.userId)
    expect(c.userId).not.toBe(a.userId)
  })

  test('não existe quando DEV_LOGIN não está ligado', async () => {
    for (const DEV_LOGIN of [undefined, '', '0', 'true']) {
      const res = await call('POST', '/auth/dev', { body: { nome: 'x' }, env: { ...env, DEV_LOGIN } })
      expect(res.status).toBe(404)
    }
  })
})

describe('sessão', () => {
  test('vale por cookie e por Bearer', async () => {
    const { cookie, userId } = await login('sessao')
    const bearer = `Bearer ${cookie.split('=')[1]}`
    for (const headers of [{ cookie }, { authorization: bearer }] as HeadersInit[]) {
      const res = await call('GET', '/api/eu', { headers })
      expect(await res.json()).toEqual({ id: userId, apelido: 'sessao' })
    }
  })

  test('ausente, adulterada, expirada, de outro segredo ou de usuário inexistente dá 401', async () => {
    const { cookie, userId } = await login('sessao2')
    const expired = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
      .setExpirationTime('-1h').sign(new TextEncoder().encode(SECRET))
    const cookies = [
      '',
      cookie.slice(0, -6) + 'AAAAAA',
      `sessao=${expired}`,
      `sessao=${await createSession(userId, 'outro-segredo-com-mais-de-32-caracteres')}`,
      `sessao=${await createSession('nao-existe', SECRET)}`,
    ]
    for (const c of cookies) expect((await call('GET', '/api/eu', { headers: { cookie: c } })).status).toBe(401)
  })

  test('atributos do cookie', async () => {
    const https = (await call('POST', '/auth/dev', { body: { nome: 'c' } })).headers.get('set-cookie')!
    for (const a of ['HttpOnly', 'SameSite=Lax', 'Path=/', 'Secure']) expect(https).toContain(a)
    const http = (await call('POST', '/auth/dev', { body: { nome: 'c' }, origin: 'http://localhost:8787' })).headers.get('set-cookie')!
    expect(http).not.toContain('Secure')
  })

  test('sair apaga o cookie', async () => {
    const res = await call('POST', '/auth/sair')
    expect(res.status).toBe(204)
    expect(res.headers.get('set-cookie')).toMatch(/^sessao=;.*Max-Age=0/)
  })

  test('segredo ausente ou curto não emite sessão', async () => {
    for (const SESSION_SECRET of [undefined, 'curto']) {
      const res = await call('POST', '/auth/dev', { body: { nome: 'x' }, env: { ...env, SESSION_SECRET } })
      expect(res.status).toBe(500)
      expect(res.headers.get('set-cookie')).toBeNull()
    }
  })
})

describe('apelido', () => {
  test('usuário novo não tem apelido; depois de escolher, aparece', async () => {
    const res = await call('POST', '/auth/dev', { body: { nome: 'novo' } })
    const cookie = cookieOf(res)
    expect(await res.json()).toMatchObject({ apelido: null })
    const bad = await call('PUT', '/api/apelido', { body: { apelido: 'ab' }, headers: { cookie } })
    expect([bad.status, await bad.json()]).toEqual([400, { motivo: 'tamanho' }])
    const good = await call('PUT', '/api/apelido', { body: { apelido: ' João 😀 ' }, headers: { cookie } })
    expect(good.status).toBe(200)
    expect(await (await call('GET', '/api/eu', { headers: { cookie } })).json()).toMatchObject({ apelido: 'João 😀' })
  })

  test('sem sessão dá 401', async () =>
    expect((await call('PUT', '/api/apelido', { body: { apelido: 'Ana' } })).status).toBe(401))
})

test('corpo inválido dá 400, não 500', async () => {
  const { cookie } = await login('corpo')
  for (const body of ['{', 'null', '[]', '{"nome":1}']) {
    expect((await call('POST', '/auth/dev', { body })).status).toBe(400)
    expect((await call('POST', '/auth/google', { body })).status).toBe(400)
    expect((await call('PUT', '/api/apelido', { body, headers: { cookie } })).status).toBe(400)
  }
})

test('escrita vinda de outro site é recusada', async () => {
  const from = (origin: string) => call('POST', '/auth/dev', { body: { nome: 'x' }, headers: { origin } })
  expect((await from('https://mal.example')).status).toBe(403)
  expect((await from(ORIGIN)).status).toBe(200)
})

test('config pública e rota desconhecida', async () => {
  expect(await (await call('GET', '/api/config')).json()).toEqual({ googleClientId: CLIENT })
  expect((await call('GET', '/api/nada')).status).toBe(404)
})
