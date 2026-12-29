import { env } from 'cloudflare:workers'
import { expect, test } from 'vitest'
import source from '../public/app.js?raw'

test('o cliente nunca interpreta texto de jogador como HTML', () => {
  expect(source.length).toBeGreaterThan(1000)
  expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/)
})

test('a página é servida', async () => {
  const res = await env.ASSETS.fetch('https://acrotime.test/')
  expect(res.status).toBe(200)
  expect(await res.text()).toContain('app.js')
})
