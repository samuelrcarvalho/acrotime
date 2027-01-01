// Conversa da sala. No computador fica sempre aberta; no celular, abre por cima da partida.

import { h } from './dom.js'

const RECUSAS = {
  vazia: 'Escreva uma mensagem.',
  longa: 'Mensagem longa demais: o limite é 120 caracteres.',
  bloqueada: 'Essa mensagem tem uma palavra que não é aceita.',
  pausa: 'A conversa está em pausa até o resultado.',
  muitas: 'Calma! Espere uns segundos e mande de novo.',
}
const MOTIVOS = {
  ofensa: 'Ofensa, ameaça ou preconceito',
  sexual: 'Conteúdo sexual',
  dados: 'Pediu ou expôs dados pessoais',
  spam: 'Propaganda ou golpe',
  outro: 'Outro motivo',
}
const NA_TELA = 100

export function criarConversa({ enviar, denunciar, rostoDe, nomeDe, aoMudar, aoAbrir = () => {} }) {
  let eu = null
  let mensagens = []
  let novas = 0
  let ultima = ''
  let faseAtual = null
  /** Só neste aparelho, até a página ser recarregada. */
  const silenciados = new Map()

  const lista = h('ul', { className: 'mensagens', role: 'log', 'aria-label': 'Mensagens', tabIndex: 0 })
  const calados = h('div', { className: 'calados' })
  const recado = h('p', { className: 'recusa', role: 'status' })
  const campo = h('input', { 'aria-label': 'Mensagem', placeholder: 'Fale com a sala', maxLength: 120, autocomplete: 'off', enterKeyHint: 'send', oninput: () => { recado.textContent = '' } })
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault()
      recado.textContent = ''
      if (campo.value.trim() === '') return
      ultima = campo.value
      if (enviar(ultima) === false) return recado.append('Sem conexão. Tente de novo.')
      campo.value = ''
      campo.focus()
    },
  }, campo, h('button', {}, 'Enviar'))
  const pausa = h('p', { className: 'pausa', hidden: true }, 'Conversa em pausa até o resultado, para ninguém pedir voto.')
  const contador = h('span', { className: 'novas', hidden: true })
  const botao = h('button', { id: 'abrir-conversa', type: 'button', 'aria-expanded': 'false', onclick: () => abrir(true) }, 'Conversa', contador)
  /** Janela aberta pelo nome de alguém. Fecha com Esc ou no botão. */
  const janela = h('dialog', { className: 'pessoa' })
  const painel = h('section', { id: 'conversa', 'aria-label': 'Conversa' },
    h('div', { className: 'linha' }, h('h2', {}, 'Conversa'), h('button', { className: 'fechar', type: 'button', onclick: () => abrir(false) }, 'Fechar')),
    lista, calados, recado, form, pausa)

  // Quem está lendo a última mensagem continua nela quando chega outra ou quando o teclado encolhe a lista.
  let noFim = true
  let altura = 0
  const descer = () => { lista.scrollTop = lista.scrollHeight }
  lista.addEventListener('scroll', () => {
    if (lista.clientHeight === altura) noFim = lista.scrollHeight - lista.scrollTop - altura < 40
  })
  new ResizeObserver(() => {
    altura = lista.clientHeight
    if (noFim) descer()
  }).observe(lista)

  const visivel = () => painel.offsetParent !== null || painel.classList.contains('aberta')

  function abrir(sim) {
    const antes = painel.classList.contains('aberta')
    painel.classList.toggle('aberta', sim)
    if (sim !== antes) aoAbrir(sim)
    botao.setAttribute('aria-expanded', String(sim))
    if (sim) {
      contar(0)
      noFim = true
      descer()
      if (!form.hidden) campo.focus()
    } else if (antes) {
      campo.blur()
    }
  }

  function contar(n) {
    novas = n
    contador.hidden = n === 0
    contador.textContent = n > 9 ? '9+' : String(n)
    botao.setAttribute('aria-label', n === 0 ? 'Conversa' : `Conversa, ${n} ${n === 1 ? 'mensagem nova' : 'mensagens novas'}`)
  }

  const opcao = (texto, onclick, className = '') => h('button', { type: 'button', className, onclick }, texto)
  const cancelar = () => opcao('Cancelar', () => janela.close(), 'cancelar')

  function escolherAcao(id, apelido) {
    janela.replaceChildren(
      h('h2', {}, apelido),
      opcao('Silenciar só para mim', () => { janela.close(); silenciar(id, apelido) }),
      opcao('Denunciar', () => escolherMotivo(id, apelido)),
      cancelar())
    if (!janela.open) janela.showModal()
  }

  function escolherMotivo(id, apelido) {
    janela.replaceChildren(
      h('h2', {}, `Denunciar ${apelido}`),
      h('p', {}, 'As últimas mensagens da sala e as frases dessa pessoa vão junto. A pessoa não fica sabendo quem denunciou.'),
      ...Object.entries(MOTIVOS).map(([motivo, texto]) => opcao(texto, () => {
        janela.close()
        if (denunciar(id, motivo) === false) recado.textContent = 'Sem conexão. Tente de novo.'
      })),
      cancelar())
    janela.querySelector('button').focus()
  }

  function silenciar(id, apelido) {
    silenciados.set(id, apelido)
    desenhar()
    aoMudar()
  }

  function desenhar() {
    const mostradas = mensagens.filter((m) => !silenciados.has(m.autorId))
    lista.replaceChildren(...mostradas.map((m, i) => {
      if (m.autorId === eu) return h('li', { className: 'minha' }, h('span', { className: 'balao' }, m.texto))
      const seguida = mostradas[i - 1]?.autorId === m.autorId
      return h('li', { className: seguida ? 'seguida' : '' },
        !seguida && rostoDe(m.autorId),
        h('span', { className: 'balao' },
          !seguida && h('button', { type: 'button', title: 'Silenciar ou denunciar', 'aria-label': `${m.apelido}: silenciar ou denunciar`, onclick: () => escolherAcao(m.autorId, m.apelido) }, m.apelido),
          m.texto))
    }))
    calados.replaceChildren(...[...silenciados].map(([id, apelido]) =>
      h('p', {}, `Você silenciou ${apelido}. `, h('button', { type: 'button', onclick: () => { silenciados.delete(id); desenhar(); aoMudar() } }, 'Desfazer'))))
    if (noFim) descer()
  }

  // No iPhone o teclado cobre o que está preso ao pé da tela; aqui o painel sobe com ele.
  const vv = window.visualViewport
  const subir = () => {
    painel.style.setProperty('--teclado', `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px`)
    painel.style.setProperty('--altura', `${vv.height}px`)
  }
  vv?.addEventListener('resize', subir)
  vv?.addEventListener('scroll', subir)

  return {
    painel,
    botao,
    /** Fica fora do painel: no celular ele está escondido durante o resultado. */
    janela,
    fechar: () => abrir(false),
    escolherAcao,
    silenciado: (id) => silenciados.has(id),
    escrevendo: () => document.activeElement === campo && campo.value !== '',
    /** Entrou ou voltou: o servidor manda as últimas em seguida. */
    comecar(id) {
      eu = id
      mensagens = []
      janela.close()
      recado.textContent = ''
      contar(0)
      desenhar()
    },
    receber(chegaram, anteriores = false) {
      mensagens = [...mensagens, ...chegaram].slice(-NA_TELA)
      desenhar()
      const deOutros = chegaram.filter((m) => m.autorId !== eu && !silenciados.has(m.autorId)).length
      if (!anteriores && !visivel()) contar(novas + deOutros)
    },
    recusar(motivo) {
      recado.textContent = RECUSAS[motivo] ?? RECUSAS.pausa
      if (campo.value === '') campo.value = ultima
    },
    /** O servidor guardou a denúncia: quem denunciou também deixa de ver a pessoa. */
    denunciada(id) {
      const apelido = mensagens.find((m) => m.autorId === id)?.apelido ?? nomeDe(id)
      if (apelido) silenciar(id, apelido)
      recado.textContent = 'Denúncia enviada. Obrigado por avisar.'
    },
    avisar(texto) {
      recado.textContent = texto
    },
    /** Hora de escrever ou votar: no celular a conversa sai da frente. */
    fase(nome) {
      const parada = nome === 'votacao'
      form.hidden = parada
      pausa.hidden = !parada
      if (parada) recado.textContent = ''
      // A mesma fase é anunciada de novo quando todos terminam: aí não fecha na cara de quem conversa.
      if (nome !== faseAtual && (nome === 'escrita' || parada)) {
        abrir(false)
        // O resultado dura poucos segundos: quem abriu a janela nele termina de denunciar na escrita.
        if (parada) janela.close()
      }
      faseAtual = nome
    },
  }
}
