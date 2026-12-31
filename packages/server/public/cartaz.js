// Imagem da frase para mandar aos amigos. É feita aqui mesmo, no aparelho de quem compartilha.

const [L, A] = [1080, 1350]
const AZUL = '#1746a2', AMARELO = '#ffd400', BILHETE = '#ffe25a', TINTA = '#12307a'
const TITULO = '"Caveat Brush", "Patrick Hand", cursive'
const TEXTO = '"Patrick Hand", "Comic Sans MS", cursive'

/** Quebra o texto em linhas que cabem na largura. Palavra maior que a linha é partida. */
export function linhas(ctx, texto, largura) {
  const prontas = []
  let atual = ''
  for (let palavra of texto.split(' ')) {
    if (atual && ctx.measureText(`${atual} ${palavra}`).width <= largura) {
      atual += ` ${palavra}`
      continue
    }
    if (atual) prontas.push(atual)
    let letras = [...palavra]
    // Sempre sai pelo menos uma letra: há símbolo mais largo que a linha inteira.
    while (letras.length > 1 && ctx.measureText(letras.join('')).width > largura) {
      let n = letras.length - 1
      while (n > 1 && ctx.measureText(letras.slice(0, n).join('')).width > largura) n--
      prontas.push(letras.slice(0, n).join(''))
      letras = letras.slice(n)
    }
    palavra = letras.join('')
    atual = palavra
  }
  return [...prontas, atual]
}

/** Escreve centralizado, no maior tamanho em que o texto cabe na altura. Devolve o tamanho usado. */
function caber(ctx, texto, { fonte, maior, menor, y, altura, cor }) {
  let tamanho = maior
  let partes
  for (;;) {
    ctx.font = `${tamanho}px ${fonte}`
    partes = linhas(ctx, texto, L - 180)
    if (partes.length * tamanho * 1.15 <= altura || tamanho <= menor) break
    tamanho -= 4
  }
  ctx.fillStyle = cor
  const passo = tamanho * 1.15
  const topo = y + (altura - partes.length * passo) / 2 + passo / 2
  partes.forEach((p, i) => ctx.fillText(p, L / 2, topo + i * passo, L - 180))
}

/** autor só vem quando a frase é de quem compartilha. */
export async function cartaz({ sigla, tema, texto, autor }) {
  // Sem as letras do site, a imagem sai com a letra do aparelho.
  await Promise.allSettled([document.fonts.load(`40px ${TITULO}`, texto), document.fonts.load(`40px ${TEXTO}`, texto)])
  const tela = document.createElement('canvas')
  tela.width = L
  tela.height = A
  const ctx = tela.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = AZUL
  ctx.fillRect(0, 0, L, A)

  ctx.font = `92px ${TITULO}`
  ctx.fillStyle = AMARELO
  ctx.fillText('AcroTime', L / 2, 105)

  const letras = [...sigla]
  const vao = 18
  const lado = Math.min(170, (L - 120 - vao * (letras.length - 1)) / letras.length)
  const inicio = (L - lado * letras.length - vao * (letras.length - 1)) / 2
  letras.forEach((letra, i) => {
    ctx.save()
    ctx.translate(inicio + i * (lado + vao) + lado / 2, 285)
    ctx.rotate((((i * 5) % 7) - 3) * 0.02)
    ctx.fillStyle = BILHETE
    ctx.fillRect(-lado / 2, -lado / 2, lado, lado)
    ctx.fillStyle = TINTA
    ctx.font = `${lado * 0.72}px ${TITULO}`
    ctx.fillText(letra, 0, lado * 0.04)
    ctx.restore()
  })

  caber(ctx, tema, { fonte: TEXTO, maior: 50, menor: 34, y: 400, altura: 130, cor: '#fff' })
  ctx.fillStyle = '#fff'
  ctx.fillRect(50, 550, L - 100, 560)
  caber(ctx, `“${texto}”`, { fonte: TITULO, maior: 100, menor: 44, y: 580, altura: autor ? 420 : 500, cor: TINTA })
  if (autor) caber(ctx, autor, { fonte: TEXTO, maior: 48, menor: 30, y: 1015, altura: 70, cor: '#48598c' })
  ctx.fillStyle = '#fff'
  ctx.font = `44px ${TEXTO}`
  ctx.fillText('Faça a sua, de graça:', L / 2, 1180)
  ctx.fillStyle = AMARELO
  ctx.font = `62px ${TITULO}`
  ctx.fillText('acrotime.tomzin.com.br', L / 2, 1255)
  const blob = await new Promise((resolve) => tela.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('a imagem não saiu')
  return new File([blob], 'acrotime.png', { type: 'image/png' })
}

/** No celular abre o compartilhamento do aparelho; no computador, baixa. Devolve true se baixou. */
export async function mandarCartaz(imagem) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [imagem] })) {
    try {
      await navigator.share({ files: [imagem] })
      return false
    } catch (erro) {
      if (erro.name === 'AbortError') return false
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(imagem)
  link.download = imagem.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  return true
}
