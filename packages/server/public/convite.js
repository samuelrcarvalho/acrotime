// Sala de amigos: o endereço com o código do grupo é o próprio convite.

const LETRAS = 'abcdefghijkmnpqrstuvwxyz23456789'
const FORMATO = /^[a-z0-9]{10}$/

export const novoGrupo = () => [...crypto.getRandomValues(new Uint8Array(10))].map((n) => LETRAS[n % LETRAS.length]).join('')
export const grupoValido = (codigo) => FORMATO.test(codigo)
export const caminhoDoGrupo = (sala, grupo) => `/jogar?${new URLSearchParams({ sala, grupo })}`

/** No celular abre o compartilhamento do aparelho; no computador, copia. Devolve true se copiou. */
export async function convidar(link) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'AcroTime', text: 'Vem jogar AcroTime comigo!', url: link })
      return false
    } catch (erro) {
      // A pessoa desistiu de compartilhar.
      if (erro.name === 'AbortError') return false
    }
  }
  try {
    await navigator.clipboard.writeText(link)
    return true
  } catch {
    prompt('Copie o link do convite:', link)
    return false
  }
}
