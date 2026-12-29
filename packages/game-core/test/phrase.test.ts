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
test('palavrinha conta quando ajuda a fechar a sigla, e não atrapalha quando não ajuda', () => {
  ok('O Macaco', 'OM')
  ok('O Macaco', 'M')
  ok('De Dia Maravilhoso', 'DM')
  ok('Na festa da cidade', 'NFDC')
  ok('Na festa da cidade', 'FC')
  ok('Acrotime: Criamos rápido, oba!', 'ACRO')
  no('O Macaco', 'AM', 'iniciais')
})
test('à está na lista de ignoradas', () => ok('Fui à Praia', 'FP'))
test('"é" (verbo) sempre conta; "e" (conjunção) é opcional', () => {
  ok('Isso é bom', 'IEB')
  ok('Pão e bolo', 'PB')
  ok('Pão e bolo', 'PEB')
  no('Isso é bom', 'IB', 'iniciais')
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
