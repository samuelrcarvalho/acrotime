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
  await l.report('xx-3:r2', people(2, 'x'))
  await l.report('xx-3:r8', people(8, 'y'))
  await l.report('xx-3:r7', people(7, 'z'))
  expect(await l.assign('a')).toBe('xx-3:r7')
  // r7 ficou com 8 pela reserva de 'a'.
  expect(await l.assign('b')).toBe('xx-3:r2')
})

test('sem vaga em nenhuma, abre outra; lista vazia remove a sala', async () => {
  const l = lobby('xx-4')
  await l.report('xx-4:r8', people(8))
  const room = await l.assign('a')
  expect(room).not.toBe('xx-4:r8')
  await l.report(room, [])
  await l.report('xx-4:r8', [])
  const again = await l.assign('b')
  expect([room, 'xx-4:r8']).not.toContain(again)
})

test('o que sabe sobrevive ao sono', async () => {
  const l = lobby('xx-5')
  const room = await l.assign('a')
  await evictDurableObject(l)
  expect(await l.assign('b')).toBe(room)
})

test('cada universo tem as próprias salas, e trocar de sala não prende a pessoa na antiga', async () => {
  const l = lobby('xx-6')
  const geral = await l.assign('a')
  const bruxos = await l.assign('a', 'bruxos')
  expect(bruxos).toMatch(/^xx-6:bruxos:[0-9a-f-]{36}$/)
  // A sala antiga ainda guarda o lugar por um tempo e avisa isso à Recepção.
  await l.report(geral, ['a'])
  expect(await l.assign('a', 'bruxos')).toBe(bruxos)
  expect(await l.assign('b', 'bruxos')).toBe(bruxos)
  expect(await l.assign('b')).toBe(geral)
})

test('conta quem está em cada universo', async () => {
  const l = lobby('xx-7')
  await l.report('xx-7:r1', people(8))
  await l.report('xx-7:r2', people(2, 'x'))
  await l.report('xx-7:bruxos:r3', people(3, 'y'))
  expect(await l.counts()).toEqual({ '': 10, bruxos: 3 })
})

test('sala de amigos nunca recebe quem não tem o link nem aparece na contagem', async () => {
  const l = lobby('xx-8')
  await l.report('xx-8:~abcdefgh23', ['a', 'b'])
  await l.report('xx-8:bruxos:~abcdefgh23', ['c'])
  expect(await l.assign('estranho')).not.toContain('~')
  expect(await l.assign('estranho', 'bruxos')).not.toContain('~')
  // Nem quem já está nela, se pedir uma sala aberta.
  expect(await l.assign('a')).not.toContain('~')
  expect(await l.counts()).toEqual({ '': 2, bruxos: 1 })
  // Mas a Recepção sabe onde a pessoa está, para poder tirá-la.
  expect(await l.roomsOf('b')).toEqual(['xx-8:~abcdefgh23'])
})
