import { expect, test } from 'vitest'
import { checkPhrase, getPack, type PhraseError } from '../src'
import { ptBR } from '../src/lang/pt-br'

const ok = (t: string, s: string) => expect(checkPhrase(t, s, ptBR)).toMatchObject({ ok: true })
const no = (t: string, s: string, reason: PhraseError) =>
  expect(checkPhrase(t, s, ptBR)).toEqual({ ok: false, reason })

test('aceita frase do desenho', () => ok('Comi o Macarrão de Sua Prima', 'CMSP'))
test('acento e cedilha equivalem à letra', () => ok('Água çedo É Ótima', 'ACEO'))
test('hífen conta como uma palavra', () => ok('Guarda-chuva molhado', 'GM'))
test('pontuação nas bordas é ignorada', () => ok('"Comi" (muito)!', 'CM'))
test('palavra ignorada nunca conta, mesmo coincidindo', () => no('O Macaco', 'OM', 'iniciais'))
test('à está na lista de ignoradas', () => ok('Fui à Praia', 'FP'))
test('"é" (verbo) conta; "e" (conjunção) não', () => {
  ok('Isso é bom', 'IEB')
  ok('Pão e bolo', 'PB')
})
test('vírgula sem espaço, espaço duplo e emoji', () => {
  ok('Comi,macarrão  só 😀 pão', 'CMSP')
  expect(checkPhrase('  Comi   macarrão ', 'CM', ptBR)).toEqual({ ok: true, text: 'Comi macarrão' })
})
test('travessão separa palavras', () => {
  ok('Comi—macarrão', 'CM')
  ok('Comi –macarrão', 'CM')
})
test('coração e número em emoji são enfeite', () => {
  ok('Comi macarrão <3', 'CM')
  ok('Comi macarrão 1️⃣', 'CM')
})
test('acento decomposto', () => ok('Água Mole'.normalize('NFD'), 'AM'))
test('palavras a mais ou a menos', () => {
  no('Comi Macarrão', 'CMS', 'iniciais')
  no('Comi Macarrão Sempre', 'CM', 'iniciais')
})
test('vazia', () => {
  no('   ', 'CM', 'vazia')
  no('😀 !!', 'CM', 'vazia')
})
test('limite de 120', () => {
  ok('C' + 'a'.repeat(117) + ' M', 'CM')
  no('C' + 'a'.repeat(118) + ' M', 'CM', 'longa')
})
test('número não vale', () => no('Comi 3 Maçãs', 'CM', 'nao_comeca_com_letra'))
test('ignoradas até o tamanho da sigla', () => {
  ok('Comi o de Maçã', 'CM')
  no('Comi o de um Maçã', 'CM', 'ignoradas_demais')
})
test('termo bloqueado, com ou sem acento', () => {
  no(`Comi ${ptBR.blockedTerms[0]}`, 'CX', 'bloqueada')
  no('Comi otario', 'CO', 'bloqueada')
})
test('getPack só conhece idiomas existentes', () => {
  expect(getPack('pt-BR')).toBe(ptBR)
  expect(getPack('xx')).toBeNull()
  expect(getPack('constructor')).toBeNull()
})
