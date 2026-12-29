// Leitura da frase enquanto a pessoa digita. É só ajuda visual: quem decide é o servidor.
// test/sigla.test.ts garante que as duas leituras concordam.

export const IGNORADAS = [
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas',
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'por', 'pelo', 'pela', 'pelos', 'pelas', 'para', 'pra', 'pro',
  'com', 'ao', 'aos', 'à', 'às', 'e', 'ou', 'que',
]

const palavras = (texto) =>
  texto
    .replace(/\s+/gu, ' ')
    .replace(/\p{C}/gu, '')
    .normalize('NFC')
    .replace(/<3|[\d#*]\uFE0F?\u20E3/gu, ' ')
    .split(/[\s,;:.!?…/–—]+/u)
    .map((p) => p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((p) => p !== '')

const inicial = (palavra) => palavra.normalize('NFD')[0].toUpperCase()

export function lerFrase(texto, sigla) {
  const letras = [...sigla]
  const todas = palavras(texto)
  const contam = todas.filter((p) => !IGNORADAS.includes(p.toLowerCase()))
  const erro = contam.findIndex((p, i) => inicial(p) !== letras[i])
  const certas = erro < 0 ? contam.length : erro
  const demais = todas.length - contam.length > letras.length
  const pecas = letras.map((letra, i) => ({
    letra,
    palavra: contam[i] ?? '',
    estado: i < certas ? 'certa' : i === erro ? 'errada' : 'vazia',
  }))
  const pronta = erro < 0 && contam.length === letras.length && !demais
  const falta = pronta
    ? 'Fechou a sigla. Pode enviar!'
    : erro >= letras.length
      ? 'Tem palavra sobrando.'
      : erro >= 0
        ? `Aqui precisa de uma palavra com ${letras[erro]}.`
        : certas < letras.length
          ? `Falta uma palavra com ${letras[certas]}. "De", "o", "que" e afins não contam.`
          : 'Tem palavrinhas demais ("de", "o", "que"...).'
  return { pecas, pronta, falta }
}
