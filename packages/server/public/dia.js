// Acrotime do dia. Texto de jogador entra sempre como nó de texto (ver dom.js).

import { h } from './dom.js'
import { noApp } from './modo.js'
import { MOTIVOS } from './motivos.js'
import { perguntar } from './perguntar.js'
import { lerFrase } from './sigla.js'
import { aceite } from './termos.js'

let tela = null
/** No aplicativo não há como recarregar: tocar de novo na aba faz isso. */
const DE_NOVO = noApp ? 'Toque em “Do dia”, aqui embaixo,' : 'Recarregue a página'
const FALHA = 'Não deu certo. Confira a conexão e tente de novo.'
const MUDOU = `O dia virou enquanto esta página estava aberta. ${DE_NOVO} para ver a sigla nova.`
const BLOQUEADO = 'Seu acesso foi bloqueado por desrespeitar as regras do chat.'

async function api(method, path, body) {
  try {
    return await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  } catch {
    return new Response(null, { status: 503 })
  }
}

/** O texto para um pedido que não deu certo. */
async function recusa(res) {
  if (res.status === 429) return 'Muitos pedidos seguidos. Espere um minuto.'
  if (res.status === 401) return `Sua entrada venceu. ${DE_NOVO} para entrar de novo.`
  const { motivo } = await res.json().catch(() => ({}))
  if (res.status === 403) return MOTIVOS[motivo] ?? BLOQUEADO
  if (motivo === 'outro_dia') return MUDOU
  if (motivo === 'ja_enviou') return `Sua frase de hoje já foi enviada. ${DE_NOVO} para ver.`
  return MOTIVOS[motivo] ?? FALHA
}

let dados = null

async function abrir() {
  const res = await api('GET', '/api/dia')
  if (!res.ok) {
    return tela.replaceChildren(h('h1', {}, 'Acrotime do dia'), h('p', { role: 'alert' }, FALHA),
      h('button', { type: 'button', className: 'principal', onclick: abrir }, 'Tentar de novo'))
  }
  dados = await res.json()
  desenhar()
}

function desenhar() {
  tela.replaceChildren(hoje(), dados.bloqueado ? '' : votar(), dados.ontem ? ontem(dados.ontem) : '')
}

/** Campo do nome e aviso dos termos, só para quem precisa deles. `garantir` devolve o erro, ou null se está tudo certo. */
function campoDoNome(aviso) {
  if (dados.apelido !== null && dados.termos) return { campo: null, garantir: async () => null }
  const nome = h('input', { required: true, maxLength: 40, autocomplete: 'nickname' })
  return {
    campo: h('div', { className: 'nome' }, dados.apelido === null && h('label', {}, 'Seu nome no jogo', nome), aceite(aviso)),
    garantir: async () => {
      if (dados.apelido === null) {
        const falhou = await darNome(nome.value)
        if (falhou) return falhou
      }
      if (!dados.termos) {
        const res = await api('POST', '/api/termos')
        if (!res.ok) return recusa(res)
        dados.termos = true
      }
      // O outro formulário também pedia.
      for (const el of tela.querySelectorAll('.nome')) el.remove()
      return null
    },
  }
}

async function darNome(apelido) {
  // Quem entrou com o Google e ainda não escolheu nome já tem sessão.
  let res = await api('PUT', '/api/apelido', { apelido })
  if (res.status === 401) res = await api('POST', '/auth/anonimo', { apelido, termos: true })
  if (!res.ok) return recusa(res)
  dados.apelido = (await res.json()).apelido
  return null
}

function hoje() {
  const { sigla, tema, universo, suaFrase, frases } = dados
  const letras = h('div', { className: 'letras', role: 'img', 'aria-label': `Sigla ${[...sigla].join(' ')}` }, ...[...sigla].map((l) => h('span', { className: 'letra' }, l)))
  const quantas = frases === 0 ? 'Ninguém escreveu ainda.' : frases === 1 ? '1 frase até agora.' : `${frases} frases até agora.`
  return h('section', { className: 'hoje' },
    h('h1', {}, 'Acrotime do dia'),
    h('p', {}, 'Uma sigla por dia, igual para todo mundo. Termina à meia-noite, no horário de Brasília.'),
    letras,
    h('p', {}, 'Tema: ', h('strong', {}, tema), universo ? ` (${universo})` : ''),
    ...(dados.bloqueado ? [h('p', { role: 'alert' }, BLOQUEADO)]
      : suaFrase !== null ? [h('p', {}, 'A sua frase de hoje:'), h('p', { className: 'enviada' }, suaFrase), h('p', {}, 'As três melhores saem amanhã, com o nome de quem escreveu.')]
        : [escrever(letras)]),
    h('p', { className: 'fraco' }, quantas))
}

function escrever(letras) {
  const { campo: nome, garantir } = campoDoNome('Ao enviar')
  const erro = h('p', { role: 'alert' })
  const dica = h('p', { className: 'dica', id: 'dica' })
  const enviar = h('button', { className: 'principal', disabled: true }, 'Enviar frase')
  const ler = () => {
    const { pecas, pronta, falta } = lerFrase(frase.value, dados.sigla)
    ;[...letras.children].forEach((el, i) => { el.dataset.estado = pecas[i].estado })
    dica.textContent = frase.value.trim() === '' ? 'Cada palavra começa com uma letra da sigla, na ordem.' : falta
    enviar.disabled = !pronta
  }
  const frase = h('textarea', { rows: 1, maxLength: 120, autocomplete: 'off', 'aria-describedby': 'dica', enterKeyHint: 'send', oninput: ler,
    onkeydown: (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      form.requestSubmit(enviar)
    } })
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault()
    if (enviar.disabled) return
    enviar.disabled = true
    erro.textContent = ''
    const semNome = await garantir()
    const res = semNome === null && await api('POST', '/api/dia/frase', { dia: dados.dia, texto: frase.value })
    if (res && res.ok) return abrir()
    erro.textContent = semNome ?? await recusa(res)
    enviar.disabled = false
  } },
    h('label', {}, 'Sua frase', frase), dica, nome, erro, enviar,
    h('small', { className: 'fraco' }, 'É uma frase por dia e, depois de enviada, ela não muda. Se ficar entre as três melhores, aparece amanhã aqui com o seu nome.'))
  ler()
  return form
}

function votar() {
  const corpo = h('div', { className: 'opcoes' })
  const erro = h('p', { role: 'alert' })
  const secao = h('section', {}, h('h2', { tabIndex: -1 }, 'Vote nas frases de hoje'), corpo, erro)
  const recado = (texto) => corpo.replaceChildren(h('p', { role: 'status' }, texto))

  const proxima = async () => {
    erro.textContent = ''
    const res = await api('POST', '/api/dia/votacao')
    if (!res.ok) return void (erro.textContent = await recusa(res))
    const v = await res.json()
    // Página aberta desde ontem: a sigla e o tema da tela são outros.
    if (v.dia && v.dia !== dados.dia) return abrir()
    if (v.motivo === 'limite') return recado('Você já votou tudo o que podia hoje. Amanhã tem mais.')
    if (v.motivo === 'sem_frases') return recado('Por enquanto não há mais frases para comparar. Volte mais tarde.')
    corpo.replaceChildren(
      h('p', { role: 'status' }, `Votação ${v.numero} de ${dados.maximo}. Toque na melhor frase.`),
      h('ul', { className: 'opcoes' }, ...v.frases.map((f) => opcao(f, v.id))))
  }
  const opcao = (f, votacaoId) => h('li', {},
    h('button', { type: 'button', className: 'frase', onclick: async () => {
      const botoes = corpo.querySelectorAll('.frase')
      for (const b of botoes) b.disabled = true
      const res = await api('POST', '/api/dia/voto', { votacaoId, fraseId: f.id })
      // 409: a frase saiu do ar, outra aba já votou ou o dia virou. A votação seguinte resolve.
      if (res.ok || res.status === 409) return proxima()
      for (const b of botoes) b.disabled = false
      erro.textContent = await recusa(res)
    } }, f.texto),
    denunciar(f.id, erro))

  if (dados.votacoes >= dados.maximo) {
    recado('Você já votou tudo o que podia hoje. Amanhã tem mais.')
    return secao
  }
  const { campo: nome, garantir } = campoDoNome('Ao votar')
  const comecar = h('button', { className: 'principal' }, 'Votar')
  corpo.append(
    h('p', {}, 'Compare até quatro frases, sem saber de quem são, e escolha a melhor.'),
    h('form', { onsubmit: async (e) => {
      e.preventDefault()
      comecar.disabled = true
      const semNome = await garantir()
      if (semNome === null) await proxima()
      else erro.textContent = semNome
      comecar.disabled = false
    } }, nome, comecar))
  return secao
}

function denunciar(fraseId, erro) {
  const botao = h('button', { type: 'button', className: 'denunciar', onclick: async () => {
    if (!(await perguntar('Denunciar esta frase para a nossa equipe?', 'Denunciar'))) return
    botao.disabled = true
    const res = await api('POST', '/api/dia/denuncia', { fraseId })
    if (res.ok) return void (botao.textContent = 'Denúncia enviada')
    botao.disabled = false
    erro.textContent = await recusa(res)
  } }, 'Denunciar')
  return botao
}

const dataDe = (dia) => dia.split('-').reverse().slice(0, 2).join('/')

function ontem({ dia, sigla, tema, frases }) {
  const erro = h('p', { role: 'alert' })
  const comVotos = frases.some((f) => f.votos > 0)
  return h('section', {},
    h('h2', {}, comVotos ? 'As melhores de ontem' : 'As frases de ontem'),
    h('p', {}, `${dataDe(dia)}, sigla ${sigla}. Tema: ${tema}`),
    h('ol', { className: 'melhores' }, ...frases.map((f, i) =>
      h('li', { className: comVotos && i === 0 ? 'primeira' : '' },
        h('p', {}, f.texto),
        h('small', {}, [comVotos && `${i + 1}º lugar`, f.sua ? `${f.apelido} (você)` : f.apelido, f.votos === 1 ? '1 voto' : `${f.votos} votos`].filter(Boolean).join(', ')),
        // Só quem tem nome denuncia; a própria frase, não.
        dados.apelido !== null && !dados.bloqueado && !f.sua && h('div', {}, denunciar(f.id, erro))))),
    erro)
}

/** Monta o Acrotime do dia dentro de um elemento. Chamar de novo busca tudo outra vez. */
export function mostrarDia(el) {
  tela = el
  return abrir()
}

const pagina = document.getElementById('dia')
if (pagina) mostrarDia(pagina)
