import { env } from 'cloudflare:workers'
import { expect, test } from 'vitest'
import admin from '../public/admin.js?raw'
import app from '../public/app.js?raw'
import cartaz from '../public/cartaz.js?raw'
import { linhas } from '../public/cartaz.js'
import convite from '../public/convite.js?raw'
import conversa from '../public/conversa.js?raw'
import demo from '../public/demo.js?raw'
import dia from '../public/dia.js?raw'
import dom from '../public/dom.js?raw'
import motivos from '../public/motivos.js?raw'
import sigla from '../public/sigla.js?raw'

const source = admin + app + cartaz + convite + conversa + demo + dia + dom + motivos + sigla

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
