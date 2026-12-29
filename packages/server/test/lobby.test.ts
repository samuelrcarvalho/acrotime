import { evictDurableObject } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { expect, test } from 'vitest'

const lobby = (name: string) => env.LOBBY.get(env.LOBBY.idFromName(name))
const people = (n: number, prefix = 'p') => Array.from({ length: n }, (_, i) => prefix + i)

test('sala nova leva o idioma no nome, e quem já tem sala volta para ela', async () => {
  const l = lobby('xx-1')
  const room = await l.assign('a')
  expect(room).toMatch(/^xx-1:[0-9a-f-]{36}$/)
  await l.report('xx-1:cheia-de-gente', people(5))
  expect(await l.assign('a')).toBe(room)
})

test('entradas simultâneas caem na mesma sala', async () => {
  const l = lobby('xx-2')
  const rooms = await Promise.all(['a', 'b', 'c'].map((id) => l.assign(id)))
  expect(new Set(rooms).size).toBe(1)
})

test('escolhe a sala com mais gente que ainda tenha vaga', async () => {
  const l = lobby('xx-3')
  await l.report('r2', people(2, 'x'))
  await l.report('r8', people(8, 'y'))
  await l.report('r7', people(7, 'z'))
  expect(await l.assign('a')).toBe('r7')
  // r7 ficou com 8 pela reserva de 'a'.
  expect(await l.assign('b')).toBe('r2')
})

test('sem vaga em nenhuma, abre outra; lista vazia remove a sala', async () => {
  const l = lobby('xx-4')
  await l.report('r8', people(8))
  const room = await l.assign('a')
  expect(room).not.toBe('r8')
  await l.report(room, [])
  await l.report('r8', [])
  const again = await l.assign('b')
  expect([room, 'r8']).not.toContain(again)
})

test('o que sabe sobrevive ao sono', async () => {
  const l = lobby('xx-5')
  const room = await l.assign('a')
  await evictDurableObject(l)
  expect(await l.assign('b')).toBe(room)
})
