import { expect, test } from 'vitest'
import { checkChat, parseClientMsg } from '../src'
import { ptBR } from '../src/lang/pt-br'

test('mensagem é limpa e aceita até 120 caracteres', () => {
  expect(checkChat('  oi\n  gente\u200b 😀 ', ptBR)).toEqual({ ok: true, text: 'oi gente 😀' })
  expect(checkChat('😀'.repeat(120), ptBR).ok).toBe(true)
  expect(checkChat('a'.repeat(121), ptBR)).toEqual({ ok: false, reason: 'longa' })
})

test('recusa mensagem vazia ou com termo bloqueado', () => {
  expect(checkChat(' \n ', ptBR)).toEqual({ ok: false, reason: 'vazia' })
  expect(checkChat('que PÔRRA é essa', ptBR)).toEqual({ ok: false, reason: 'bloqueada' })
})

test('contrato: conversar precisa de texto', () => {
  expect(parseClientMsg('{"tipo":"conversar","texto":"oi","x":1}')).toEqual({ tipo: 'conversar', texto: 'oi' })
  expect(parseClientMsg('{"tipo":"conversar","texto":1}')).toBeNull()
})

test('contrato: denunciar aceita só os motivos conhecidos', () => {
  expect(parseClientMsg('{"tipo":"denunciar","jogadorId":"b","motivo":"spam"}')).toEqual({ tipo: 'denunciar', jogadorId: 'b', motivo: 'spam' })
  expect(parseClientMsg('{"tipo":"denunciar","jogadorId":"b","motivo":"x"}')).toBeNull()
  expect(parseClientMsg('{"tipo":"denunciar","motivo":"spam"}')).toBeNull()
})
