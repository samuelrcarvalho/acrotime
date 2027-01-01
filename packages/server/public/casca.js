// O que só existe no aplicativo: barra de baixo, páginas de leitura por cima do jogo, telas que deslizam e resposta ao toque.

import { h, icone } from './dom.js'
import { noApp } from './modo.js'
import { criarPilha } from './pilha.js'
import { somLigado } from './som.js'

export const LEITURAS = {
  '/como-jogar': 'Como jogar',
  '/regras-do-chat': 'Regras do chat',
  '/privacidade': 'Privacidade',
  '/termos': 'Termos de uso',
  '/protecao-infantil': 'Proteção infantil',
  '/apagar-conta': 'Como apagar a conta',
}
const ABAS = [['jogar', 'Jogar'], ['dia', 'Do dia'], ['conta', 'Conta']]

export const pilha = noApp ? criarPilha() : { abrir: () => null, retirar() {} }

const raiz = document.documentElement
const calmo = matchMedia('(prefers-reduced-motion: reduce)')

/** A tela nova entra deslizando: da direita ao avançar, da esquerda ao voltar. */
export function surgir(el, sentido = 1) {
  if (!noApp || calmo.matches) return
  el.animate([{ transform: `translateX(${sentido * 48}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
}

export const voltarPara = (onclick) =>
  h('button', { type: 'button', className: 'voltar', onclick }, icone('voltar'), 'Voltar')

const barra = h('nav', { id: 'abas', 'aria-label': 'Principal' })

/** Mostra a barra com essa aba acesa, ou esconde a barra (null). */
export function marcarAba(aba) {
  raiz.classList.toggle('com-abas', aba !== null)
  for (const b of barra.children) {
    if (b.dataset.aba === aba) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  }
}

/** Com uma página de leitura aberta, o que está embaixo não recebe toque nem foco. */
function isolar() {
  const aberta = [...document.querySelectorAll('.leitura')].at(-1)
  for (const el of document.body.children) el.inert = aberta !== undefined && el !== aberta
}

/** Abre uma página do site por cima do jogo, sem o menu e o rodapé dela. */
export function ler(path) {
  const antes = document.activeElement
  const corpo = h('div', { className: 'texto' })
  const tirar = () => {
    tela.remove()
    isolar()
    antes?.focus?.({ preventScroll: true })
  }
  const voltar = voltarPara(() => { pilha.retirar(camada); tirar() })
  const tela = h('div', { className: 'leitura', role: 'dialog', 'aria-label': LEITURAS[path] }, h('header', {}, voltar), corpo)
  const camada = pilha.abrir(tirar)
  const carregar = async () => {
    corpo.replaceChildren(h('p', { role: 'status' }, 'Carregando…'))
    try {
      const res = await fetch(path)
      if (!res.ok) throw new Error(String(res.status))
      // Página nossa, sem texto de jogador. Lida à parte, sem rodar nada dela.
      const pagina = new DOMParser().parseFromString(await res.text(), 'text/html')
      corpo.replaceChildren(...pagina.querySelector('article').childNodes)
    } catch {
      corpo.replaceChildren(h('p', { role: 'alert' }, 'Não foi possível abrir. Confira a conexão.'), h('button', { type: 'button', className: 'principal', onclick: carregar }, 'Tentar de novo'))
    }
  }
  document.body.append(tela)
  isolar()
  surgir(tela)
  voltar.focus({ preventScroll: true })
  carregar()
}

/** Fecha as páginas de leitura abertas. Devolve se havia alguma. */
export function fecharLeituras() {
  const abertas = document.querySelectorAll('.leitura')
  for (const el of abertas) el.querySelector('.voltar').click()
  return abertas.length > 0
}

export function montarCasca(irPara) {
  barra.append(...ABAS.map(([aba, nome]) => h('button', { type: 'button', 'data-aba': aba, onclick: () => irPara(aba) }, icone(aba), nome)))
  document.body.append(barra)

  // Links do site abrem aqui dentro.
  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('a[href]')
    if (!link || link.origin !== location.origin || link.hasAttribute('download')) return
    const path = link.pathname
    if (!(path in LEITURAS) && !['/', '/jogar', '/dia'].includes(path)) return
    e.preventDefault()
    if (path in LEITURAS) ler(path)
    else irPara(path === '/dia' ? 'dia' : 'jogar', true)
  })

  // Um toque curto no aparelho, para quem não desligou o som.
  document.addEventListener('click', (e) => {
    if (somLigado() && e.target.closest?.('button, .sala input')) navigator.vibrate?.(8)
  }, { capture: true })

  // Com o teclado aberto, a barra sai do caminho. Ela só volta depois que o toque termina, para nada fugir do dedo.
  const campo = () => document.activeElement?.matches('textarea, input:not([type=radio])') && matchMedia('(pointer: coarse)').matches
  addEventListener('focusin', () => campo() && raiz.classList.add('digitando'))
  addEventListener('focusout', () => setTimeout(() => campo() || raiz.classList.remove('digitando'), 300))
}
