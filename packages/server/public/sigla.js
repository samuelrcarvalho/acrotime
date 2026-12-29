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

/**
 * Casa as palavras com a sigla, na ordem. Palavrinha pode valer letra ou ser pulada, o que ajudar.
 * Devolve as palavras que fecharam cada letra e a primeira que não coube, se houver.
 */
function casar(todas, letras) {
  // Para cada quantidade de letras fechadas, as palavras usadas até ali.
  let caminhos = new Map([[0, []]])
  for (const palavra of todas) {
    const novos = new Map(IGNORADAS.includes(palavra.toLowerCase()) ? caminhos : [])
    for (const [n, usadas] of caminhos)
      if (letras[n] === inicial(palavra) && !novos.has(n + 1)) novos.set(n + 1, [...usadas, palavra])
    if (novos.size === 0) {
      const abertos = [...caminhos.keys()].filter((n) => n < letras.length)
      return { usadas: caminhos.get(abertos.length > 0 ? Math.max(...abertos) : letras.length), intrusa: palavra }
    }
    caminhos = novos
  }
  return { usadas: caminhos.get(Math.max(...caminhos.keys())), intrusa: null }
}

export function lerFrase(texto, sigla) {
  const letras = [...sigla]
  const todas = palavras(texto)
  const { usadas, intrusa } = casar(todas, letras)
  const certas = usadas.length
  const demais = todas.length - letras.length > letras.length
  const pecas = letras.map((letra, i) => ({
    letra,
    palavra: usadas[i] ?? (i === certas && intrusa ? intrusa : ''),
    estado: i < certas ? 'certa' : i === certas && intrusa ? 'errada' : 'vazia',
  }))
  const pronta = !intrusa && certas === letras.length && !demais
  const falta = pronta
    ? 'Fechou a sigla. Pode enviar!'
    : intrusa
      ? certas === letras.length ? 'Tem palavra sobrando.' : `Aqui precisa de uma palavra com ${letras[certas]}.`
      : certas < letras.length
        ? `Falta uma palavra com ${letras[certas]}.`
        : 'Tem palavrinhas demais ("de", "o", "que"...).'
  return { pecas, pronta, falta }
}
