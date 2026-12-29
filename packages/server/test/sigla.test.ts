import { checkPhrase, getPack } from '@acrotime/game-core'
import { expect, test } from 'vitest'
import { IGNORADAS, lerFrase } from '../public/sigla.js'

const pack = getPack('pt-BR')!

test('o cliente ignora as mesmas palavras que o servidor', () => {
  expect([...IGNORADAS].sort()).toEqual([...pack.ignoredWords].sort())
})

test.each([
  ['Perdi a Chave no Miolo do Gato', 'PCMG'],
  ['Comi,macarrão  só 😀 pão', 'CMSP'],
  ['Comi—macarrão <3', 'CM'],
  ['Comi macarrão 1️⃣', 'CM'],
  ['Água çedo É Ótima', 'ACEO'],
  ['Água Mole'.normalize('NFD'), 'AM'],
  ['"Comi" (muito)!', 'CM'],
  ['Guarda-chuva molhado', 'GM'],
  ['Pão e bolo', 'PB'],
  ['O Macaco', 'OM'],
  ['Comi 3 Maçãs', 'CM'],
  ['Comi Macarrão Sempre', 'CM'],
  ['Comi', 'CM'],
  ['Comi o de um Maçã', 'CM'],
  ['', 'CM'],
])('concorda com o servidor: %s (%s)', (frase, sigla) => {
  expect(lerFrase(frase, sigla).pronta).toBe(checkPhrase(frase, sigla, pack).ok)
})

test('concorda com o servidor em frases feitas com todo o vocabulário', () => {
  for (const [letra, palavras] of Object.entries(pack.botWords))
    for (const p of Object.values(palavras).flat()) expect(lerFrase(`${p} de ${p}`, letra + letra).pronta, p).toBe(true)
})

test('diz o que falta em cada letra', () => {
  const { pecas, falta } = lerFrase('Perdi a banana', 'PCMG')
  expect(pecas.map((p) => [p.letra, p.palavra, p.estado])).toEqual([
    ['P', 'Perdi', 'certa'], ['C', 'banana', 'errada'], ['M', '', 'vazia'], ['G', '', 'vazia'],
  ])
  expect(falta).toBe('Aqui precisa de uma palavra com C.')
  expect(lerFrase('Perdi', 'PC').falta).toMatch(/^Falta uma palavra com C\./)
  expect(lerFrase('Perdi chave hoje', 'PC').falta).toBe('Tem palavra sobrando.')
})
