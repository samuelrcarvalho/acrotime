import { expect, test } from 'vitest'
import { checkNick } from '../src'
import { ptBR } from '../src/lang/pt-br'

test('apelido válido perde espaços das bordas', () =>
  expect(checkNick('  Ana  ', ptBR)).toEqual({ ok: true, nick: 'Ana' }))
test('tamanho de 3 a 16', () => {
  expect(checkNick('ab', ptBR)).toEqual({ ok: false, reason: 'tamanho' })
  expect(checkNick('a'.repeat(16), ptBR).ok).toBe(true)
  expect(checkNick('a'.repeat(17), ptBR)).toEqual({ ok: false, reason: 'tamanho' })
})
test('termo bloqueado', () => expect(checkNick('babaca', ptBR)).toEqual({ ok: false, reason: 'bloqueado' }))
test('caracteres invisíveis são removidos', () =>
  expect(checkNick('Jo\u0000ão\u200B 😀', ptBR)).toEqual({ ok: true, nick: 'João 😀' }))
