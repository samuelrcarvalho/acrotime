import { env } from 'cloudflare:workers'
import { expect, test } from 'vitest'
import admin from '../public/admin.js?raw'
import app from '../public/app.js?raw'
import casca from '../public/casca.js?raw'
import cartaz from '../public/cartaz.js?raw'
import { linhas } from '../public/cartaz.js'
import convite from '../public/convite.js?raw'
import conversa from '../public/conversa.js?raw'
import demo from '../public/demo.js?raw'
import dia from '../public/dia.js?raw'
import dom from '../public/dom.js?raw'
import entrada from '../public/entrada.js?raw'
import instalar from '../public/instalar.js?raw'
import modo from '../public/modo.js?raw'
import motivos from '../public/motivos.js?raw'
import perguntar from '../public/perguntar.js?raw'
import pilha from '../public/pilha.js?raw'
import sigla from '../public/sigla.js?raw'
import termos from '../public/termos.js?raw'

const source = admin + app + cartaz + casca + convite + conversa + demo + dia + dom + entrada + instalar + modo + motivos + perguntar + pilha + sigla + termos

test('o cliente nunca interpreta texto de jogador como HTML', () => {
  expect(source.length).toBeGreaterThan(1000)
  expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/)
})

test('o jogo é servido em /jogar', async () => {
  const res = await env.ASSETS.fetch('https://acrotime.test/jogar')
  expect(res.status).toBe(200)
  expect(await res.text()).toContain('app.js')
})

test('na imagem, letra mais larga que a linha não prende o desenho', () => {
  const ctx = { measureText: (t: string) => ({ width: [...t].reduce((n, l) => n + (l === '﷽' ? 2000 : 100), 0) }) }
  expect(linhas(ctx, 'ab ﷽﷽ cd', 900)).toEqual(['ab', '﷽', '﷽', 'cd'])
  expect(linhas(ctx, 'abcdefghijkl', 900)).toEqual(['abcdefghi', 'jkl'])
  // Um emoji ocupa duas posições no texto e não pode ser partido ao meio.
  expect(linhas({ measureText: (t: string) => ({ width: t.length * 1000 }) }, '😀😀', 900)).toEqual(['😀', '😀'])
})

test('o manifesto aponta para páginas e ícones que existem, no tamanho declarado', async () => {
  const pega = (path: string) => env.ASSETS.fetch(`https://acrotime.test${path}`)
  const res = await pega('/manifest.webmanifest')
  expect(res.headers.get('content-type')).toContain('manifest+json')
  const m = await res.json<any>()
  for (const path of [m.start_url, ...m.shortcuts.map((s: any) => s.url), '/sem-conexao', '/sw.js']) expect((await pega(path)).status, path).toBe(200)
  for (const { src, sizes } of m.icons) {
    const png = new DataView(await (await pega(src)).arrayBuffer())
    expect(`${png.getUint32(16)}x${png.getUint32(20)}`, src).toBe(sizes)
  }
})

test('o vínculo com o app Android é servido como JSON e aponta para o pacote certo', async () => {
  const res = await env.ASSETS.fetch('https://acrotime.test/.well-known/assetlinks.json')
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toContain('application/json')
  const [{ relation, target }] = await res.json<any>()
  expect(relation).toEqual(['delegate_permission/common.handle_all_urls'])
  expect(target.package_name).toBe('br.com.tomzin.acrotime')
  for (const f of target.sha256_cert_fingerprints) expect(f).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
})

test('as letras são servidas daqui, e não pelo Google', async () => {
  const pega = (path: string) => env.ASSETS.fetch(`https://acrotime.test${path}`)
  const base = await (await pega('/base.css')).text()
  const letras = [...base.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]!)
  expect(letras).toHaveLength(4)
  for (const path of letras) expect((await pega(path)).status, path).toBe(200)
  for (const path of ['/jogar', '/dia', '/admin']) expect(await (await pega(path)).text(), path).not.toContain('fonts.g')
})
