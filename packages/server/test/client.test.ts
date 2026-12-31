import { env } from 'cloudflare:workers'
import { expect, test } from 'vitest'
import admin from '../public/admin.js?raw'
import app from '../public/app.js?raw'
import cartaz from '../public/cartaz.js?raw'
import convite from '../public/convite.js?raw'
import conversa from '../public/conversa.js?raw'
import demo from '../public/demo.js?raw'
import dom from '../public/dom.js?raw'
import sigla from '../public/sigla.js?raw'

const source = admin + app + cartaz + convite + conversa + demo + dom + sigla

test('o cliente nunca interpreta texto de jogador como HTML', () => {
  expect(source.length).toBeGreaterThan(1000)
  expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/)
})

test('o jogo é servido em /jogar', async () => {
  const res = await env.ASSETS.fetch('https://acrotime.test/jogar')
  expect(res.status).toBe(200)
  expect(await res.text()).toContain('app.js')
})
