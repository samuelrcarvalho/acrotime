// Confirmação antes de algo sem volta. No aplicativo é uma janela do próprio jogo; no navegador, a dele.

import { h } from './dom.js'
import { noApp } from './modo.js'

export function perguntar(texto, sim) {
  if (!noApp) return Promise.resolve(confirm(texto))
  return new Promise((resolve) => {
    const fechar = (valor) => () => janela.close(valor)
    const janela = h('dialog', { className: 'pessoa', 'aria-label': texto, onclose: () => { janela.remove(); resolve(janela.returnValue === 'sim') } },
      h('p', {}, texto),
      h('button', { type: 'button', className: 'sim', onclick: fechar('sim') }, sim),
      h('button', { type: 'button', className: 'cancelar', onclick: fechar('') }, 'Cancelar'))
    document.body.append(janela)
    janela.showModal()
  })
}
