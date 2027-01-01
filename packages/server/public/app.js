// Telas do AcroTime. Texto de jogador entra sempre como nó de texto (ver dom.js).

import { confete, h, icone, rabisco, rosto, simbolo, sino } from './dom.js'
import { cartaz, mandarCartaz } from './cartaz.js'
import { caminhoDoGrupo, convidar, grupoValido, novoGrupo } from './convite.js'
import { criarConversa } from './conversa.js'
import { LEITURAS, fecharLeituras, ler, marcarAba, montarCasca, pilha, surgir, voltarPara } from './casca.js'
import { mostrarDia } from './dia.js'
import { noApp } from './modo.js'
import { MOTIVOS } from './motivos.js'
import { perguntar } from './perguntar.js'
import { aceite } from './termos.js'
import { lerFrase } from './sigla.js'
import { mudarSom, somLigado, tocar } from './som.js'

const ERROS = {
  mensagem_invalida: 'O servidor não entendeu a mensagem.',
  fora_de_fase: 'O tempo dessa fase já acabou.',
  ja_enviou: 'Sua frase já foi enviada.',
  nao_pode_escrever: 'Você entrou no meio: escreve a partir da próxima rodada.',
  voto_invalido: 'Esse voto não vale.',
  denuncia_invalida: 'Não dá mais para denunciar essa pessoa: ela saiu da sala.',
  denuncia_falhou: 'A denúncia não foi enviada. Tente de novo.',
  muitas_mensagens: 'Calma! Espere uns segundos e tente de novo.',
}
const FASES = { sorteio: 'Prepare-se', escrita: 'Escreva', votacao: 'Vote', resultado: 'Resultado', podio: 'Fim da partida' }
/** Fases em que o fim do tempo pede pressa. */
const COM_PRESSA = ['escrita', 'votacao']

const app = document.getElementById('app')

/** Telas fora da partida. */
function mostrar(...conteudo) {
  delete app.dataset.fase
  // No aplicativo, toda tela no caminho de uma partida tem como voltar.
  app.replaceChildren(...(partida ? [voltarPara(() => irPara('jogar'))] : []), ...conteudo)
  if (!noApp) return
  scrollTo(0, 0)
  surgir(app, sentido)
  sentido = 1
}

// --- aplicativo: abas embaixo e botão voltar ---

let aba = 'jogar'
/** Lado de onde vem a próxima tela: -1 quando a pessoa está voltando. */
let sentido = 1
/** Camadas do botão voltar: a aba fora de Jogar e a partida, do convite ao pódio. */
let camadaDaAba = null
let partida = null
/** Já se sabe quem está jogando, então Jogar abre direto nas salas. */
let pronto = false
/** A pessoa acabou de deixar uma partida. */
let deixou = false
let telaDoDia = null

const ORDEM = ['jogar', 'dia', 'conta']

/** `porLink`: um link dentro de uma página de leitura só fecha a leitura se há partida em andamento. */
function irPara(nova, porLink = false) {
  if (fecharLeituras() && partida && porLink && nova === 'jogar') return
  const denovo = nova === aba && !partida
  sairDaPartida()
  if (nova === 'jogar') {
    pilha.retirar(camadaDaAba)
    camadaDaAba = null
    // O link "Jogar em uma sala aberta" de um convite quebrado.
    if (grupo !== null && !grupoValido(grupo)) grupo = null
  } else {
    camadaDaAba ??= pilha.abrir(() => {
      camadaDaAba = null
      abrirAba('jogar')
    })
  }
  abrirAba(nova, denovo)
}

function abrirAba(nova, denovo = false) {
  sentido = ORDEM.indexOf(nova) < ORDEM.indexOf(aba) ? -1 : 1
  aba = nova
  marcarAba(aba)
  if (aba === 'dia') abaDoDia(denovo)
  else if (aba === 'conta') abaDaConta()
  else if (pronto) telaInicial()
  else start()
}

/** Deixa a partida e volta a mostrar a barra. Quem chama desenha a tela seguinte. */
function sairDaPartida() {
  if (!partida) return
  deixou = game !== null
  conversa.fechar()
  largar()
  pilha.retirar(partida)
  partida = null
}

function entrarNaPartida() {
  if (!noApp || partida) return
  partida = pilha.abrir(() => {
    sairDaPartida()
    abrirAba('jogar')
    surgir(app, -1)
  }, grupo === null ? '/jogar' : caminhoDoGrupo(sala, grupo))
  marcarAba(null)
}

/** Telas de entrada, aviso e bloqueio ficam na aba Jogar, mesmo quando surgem no meio de outra coisa. */
function naAbaJogar() {
  if (!noApp) return
  sairDaPartida()
  pilha.retirar(camadaDaAba)
  camadaDaAba = null
  aba = 'jogar'
  marcarAba(aba)
}

function telaInicial() {
  naAbaJogar()
  const lugar = deixou && h('p', { className: 'fraco' }, 'Seu lugar na partida que você deixou fica guardado por 1 minuto.')
  deixou = false
  mostrar(logo(), h('div', { className: 'entrar' },
    grupo !== null && h('button', { type: 'button', className: 'secundario', onclick: play }, 'Voltar à sala de amigos'),
    lugar,
    h('form', { onsubmit: (e) => { e.preventDefault(); jogarEm(e.submitter?.name === 'amigos') } },
      h('section', {}, salas(), h('div', { className: 'botoes' }, h('button', { className: 'principal' }, 'Jogar'), botaoAmigos())))))
}

/** A frase em andamento continua lá ao trocar de aba; tocar de novo na aba busca tudo outra vez. */
function abaDoDia(denovo) {
  const escrevendo = telaDoDia?.querySelector('textarea')?.value.trim()
  telaDoDia ??= h('div', { id: 'dia' }, h('h1', {}, 'Acrotime do dia'), h('p', { role: 'status' }, 'Carregando…'))
  mostrar(telaDoDia)
  if (denovo || !escrevendo) mostrarDia(telaDoDia)
}

async function abaDaConta() {
  const titulo = h('h1', {}, 'Minha conta')
  const sobre = h('nav', { className: 'sobre', 'aria-label': 'Sobre o jogo' }, ...Object.entries(LEITURAS).map(([href, nome]) => h('a', { href }, nome, icone('voltar'))))
  const corpo = h('section', {}, h('p', { role: 'status' }, 'Carregando…'))
  mostrar(titulo, corpo, sobre)
  const res = await api('GET', '/api/conta').catch(() => null)
  const conta = res?.ok && await res.json()
  if (!corpo.isConnected) return
  if (conta) corpo.replaceChildren(...daConta(conta))
  else if (res?.status === 401) corpo.replaceChildren(h('p', {}, 'Você ainda não entrou. Para começar, diga seu nome na aba Jogar.'), comGoogle('Já joga com uma conta Google? Entre para usar o mesmo nome:'))
  else corpo.replaceChildren(h('p', { role: 'alert' }, 'Não foi possível abrir sua conta. Confira a conexão.'), h('button', { type: 'button', className: 'principal', onclick: abaDaConta }, 'Tentar de novo'))
}

const api = (method, path, body) =>
  fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })

// --- entrada ---

async function start() {
  if (grupo !== null && !grupoValido(grupo)) {
    return mostrar(logo(), h('p', {}, 'Este convite está incompleto. Peça o link de novo a quem convidou você.'), h('a', { href: '/jogar' }, 'Jogar em uma sala aberta'))
  }
  if (noApp && !app.hasChildNodes()) mostrar(logo())
  const res = await api('GET', '/api/eu').catch((erro) => { if (!noApp) throw erro })
  // No aplicativo, a pessoa pode ter trocado de aba enquanto a resposta vinha.
  if (noApp && aba !== 'jogar') return
  if (!res) return mostrar(logo(), h('p', { role: 'alert' }, 'Não deu para conectar. Confira a internet.'), h('button', { type: 'button', className: 'principal', onclick: start }, 'Tentar de novo'))
  if (!res.ok) return showLogin()
  proceed(await res.json())
}

const BLOQUEADO = 'Seu acesso foi bloqueado por desrespeitar as regras do chat.'
const proceed = (user) => (user.bloqueado ? showBlocked() : user.apelido === null ? showNick() : user.aceitar ? showTermos() : seguir())

/** Com a pessoa identificada: no site, direto para a partida; no aplicativo, para as salas, menos quem veio por convite. */
function seguir() {
  pronto = true
  if (noApp && grupo === null) telaInicial()
  else play()
}

function textForm(label, button, onSubmit, extra, amigos = false) {
  const input = h('input', { 'aria-label': label, placeholder: label, required: true, maxLength: 40 })
  const error = h('p', { role: 'alert' })
  return h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault()
        error.textContent = (await onSubmit(input.value, e.submitter?.name === 'amigos')) ?? ''
      },
    },
    h('section', {}, input, extra, h('div', { className: 'botoes' }, h('button', { className: 'principal' }, button), amigos && botaoAmigos()), error),
  )
}

const botaoAmigos = () => h('button', { className: 'secundario', name: 'amigos' }, 'Jogar com amigos')

const bilhetes = (sigla, classe = '') =>
  h('div', { className: `bilhetes ${classe}`, role: 'img', 'aria-label': `Sigla ${[...sigla].join(' ')}` },
    ...[...sigla].map((l, i) => h('span', { className: 'bilhete', style: `--i:${i}` }, l)))

const logo = () => h('h1', { className: 'logo' }, 'AcroTime', rabisco())

const exemplo = () =>
  h('figure', { className: 'exemplo' },
    bilhetes('ACRO', 'cai'),
    h('figcaption', {},
      h('span', { className: 'fraco' }, 'Tema: Jogo on-line'),
      h('strong', {}, 'Acrotime: Criamos rápido, oba!')))

/** A sala escolhida fica no aparelho; sem armazenamento, vale enquanto a página estiver aberta. */
let sala = 'geral'
try {
  sala = localStorage.getItem('sala') ?? sala
} catch {}
/** Vindo da página de uma sala, ela já chega escolhida. O endereço volta ao normal para recarregar não desfazer uma troca. */
const busca = new URLSearchParams(location.search)
const pedida = busca.get('sala')
/** Código da sala de amigos, ou null numa sala aberta. Fica no endereço, para recarregar voltar ao mesmo lugar. */
let grupo = busca.get('grupo')
if (grupo !== null) sala = pedida ?? 'geral'
else if (pedida) {
  escolher(pedida)
  history.replaceState(history.state, '', location.pathname)
}
function escolher(id) {
  sala = id
  try {
    localStorage.setItem('sala', id)
  } catch {}
}

const convite = () => new URL(caminhoDoGrupo(sala, grupo), location.origin).href

function botaoConvidar(texto, className = '') {
  const botao = h('button', { type: 'button', className, onclick: async () => {
    if (!(await convidar(convite()))) return
    botao.textContent = 'Link copiado!'
    setTimeout(() => { botao.textContent = texto }, 2_500)
  } }, texto)
  return botao
}

/** Entra na sala aberta escolhida, ou cria uma de amigos com o mesmo assunto e mostra o convite antes. */
function jogarEm(comAmigos) {
  grupo = comAmigos ? novoGrupo() : null
  // No aplicativo o endereço vai com a camada da partida.
  if (!noApp || partida) history.replaceState(history.state, '', comAmigos ? caminhoDoGrupo(sala, grupo) : '/jogar')
  pronto = true
  if (!comAmigos) return play()
  entrarNaPartida()
  mostrar(
    logo(),
    h('h2', {}, 'Sua sala está pronta'),
    h('p', {}, 'Mande o link para seus amigos. Só entra quem tiver o link, e ele não vence: dá para usar de novo outro dia.'),
    botaoConvidar('Convidar', 'principal'),
    h('input', { readOnly: true, value: convite(), 'aria-label': 'Link do convite', onfocus: (e) => e.target.select() }),
    h('button', { type: 'button', className: 'secundario', onclick: play }, 'Entrar na sala'),
  )
}

/** Para quem chegou por um link e ainda não tem nome. */
function chamado() {
  const texto = h('p', { className: 'convite' }, 'Você recebeu um convite para jogar com amigos.')
  api('GET', '/api/salas').then(async (res) => {
    const nome = res.ok && (await res.json()).find((s) => s.id === sala)?.nome
    if (nome) texto.append(` Assunto: ${nome}.`)
  }).catch(() => {})
  return texto
}

/** Lista de salas para escolher. Sem resposta do servidor, a pessoa joga assim mesmo, na sala que já valia. */
function salas() {
  const lista = h('div', { className: 'salas' })
  const quadro = h('fieldset', { hidden: true }, h('legend', {}, 'Onde quer jogar?'), lista)
  api('GET', '/api/salas').then(async (res) => {
    if (!res.ok) return
    const todas = await res.json()
    if (!todas.some((s) => s.id === sala)) escolher('geral')
    lista.replaceChildren(...todas.map((s) =>
      h('label', { className: 'sala' },
        h('input', { type: 'radio', name: 'sala', value: s.id, checked: s.id === sala, onchange: () => escolher(s.id) }),
        h('span', {}, simbolo(s.simbolo), h('b', {}, s.nome), h('small', {}, s.jogando > 0 ? `${s.jogando} jogando` : 'vazia')))))
    quadro.hidden = false
  }).catch(() => {})
  return quadro
}

const doDia = () =>
  h('p', { className: 'convite' }, 'Com pouco tempo? ', h('a', { href: '/dia' }, 'Jogue o Acrotime do dia'), ': uma sigla só, sem relógio.')

const rodape = () =>
  h('nav', { className: 'fraco rodape', 'aria-label': 'Sobre o jogo' },
    ...[['/', 'Início'], ['/como-jogar', 'Como jogar'], ['/regras-do-chat', 'Regras do chat'], ['/privacidade', 'Privacidade'], ['/termos', 'Termos']]
      .map(([href, texto]) => h('a', { href }, texto)))

/** Botão do Google, só se a entrada estiver ligada no servidor. Sem ele, o resto da tela funciona igual. */
function comGoogle(texto) {
  const botao = h('div')
  const error = h('p', { role: 'alert' })
  const quadro = h('div', { className: 'google', hidden: true }, h('p', { className: 'fraco' }, texto), botao, error)
  const preparar = async () => {
    const { googleClientId } = await (await api('GET', '/api/config')).json()
    if (!googleClientId) return
    if (!window.google?.accounts) {
      await new Promise((onload, onerror) =>
        document.head.append(h('script', { src: 'https://accounts.google.com/gsi/client', async: true, onload, onerror })))
    }
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async ({ credential }) => {
        const res = await api('POST', '/auth/google', { credential }).catch(() => null)
        if (res?.ok) return proceed(await res.json())
        error.textContent = res?.status === 429 ? CHEIO : 'O Google não confirmou o login. Tente de novo.'
      },
    })
    quadro.hidden = false
    window.google.accounts.id.renderButton(botao, { locale: 'pt-BR' })
  }
  preparar().catch(() => {})
  return quadro
}

const CHEIO = 'Muita gente entrou por essa rede agora. Espere um minuto e tente de novo.'

/** Primeira tela: basta um nome. */
function showLogin() {
  naAbaJogar()
  pronto = false
  telaDoDia = null
  const email = h('input', { type: 'email', 'aria-label': 'E-mail (opcional)', placeholder: 'E-mail (opcional)', maxLength: 254, autocomplete: 'email' })
  mostrar(
    h('div', { className: 'apresenta' }, logo(), h('p', { className: 'chamada' }, 'Crie uma frase com as iniciais de cada letra e com o tema escolhido. Vote na melhor.'),
    exemplo()),
    h('div', { className: 'entrar' },
      grupo !== null && chamado(),
      textForm('Seu nome', 'Jogar', async (apelido, comAmigos) => {
        const res = await api('POST', '/auth/anonimo', { apelido, email: email.value, termos: true })
        if (res.ok) return grupo === null ? jogarEm(comAmigos) : play()
        if (res.status === 429) return CHEIO
        return res.status === 400 ? MOTIVOS[(await res.json()).motivo] : 'Não foi possível entrar. Tente de novo.'
      }, h('div', { className: 'cadastro' }, email, aceite('Ao entrar'), grupo === null && salas()), grupo === null),
      grupo === null && !noApp && doDia(), comGoogle('Para usar o mesmo nome em outro aparelho:'), !noApp && rodape()),
  )
}
function showNick() {
  naAbaJogar()
  mostrar(
    logo(),
    h('h2', {}, 'Como quer ser chamado?'),
    textForm('Apelido', 'Jogar', async (apelido) => {
      const res = await api('PUT', '/api/apelido', { apelido })
      if (res.ok) return start()
      return res.status === 400 ? MOTIVOS[(await res.json()).motivo] : 'Não foi possível salvar.'
    }),
  )
}

/** Para quem já tinha conta antes de o aceite existir, ou acabou de entrar com o Google. */
function showTermos() {
  naAbaJogar()
  const error = h('p', { role: 'alert' })
  const botao = h('button', { type: 'button', className: 'principal', onclick: async () => {
    botao.disabled = true
    const res = await api('POST', '/api/termos').catch(() => null)
    if (res?.ok) return seguir()
    botao.disabled = false
    error.textContent = 'Não deu certo. Confira a conexão e tente de novo.'
  } }, 'Aceitar e jogar')
  mostrar(logo(), h('h2', {}, 'Antes de jogar'), aceite('Ao continuar'), botao, error, ...(noApp ? [] : [rodape()]))
}

// --- jogo ---

const topo = h('header', { id: 'topo' })
const acao = h('section', { id: 'acao' })
const aviso = h('p', { id: 'aviso', role: 'status' })
const placar = h('section', { id: 'placar' })
const conversa = criarConversa({ enviar: (texto) => send({ tipo: 'conversar', texto }), denunciar: (jogadorId, motivo) => send({ tipo: 'denunciar', jogadorId, motivo }), rostoDe: (id) => faceOf(id), nomeDe: (id) => vistos.get(id)?.apelido, aoMudar: () => ['resultado', 'podio'].includes(game?.fase) && drawAction(), aoAbrir: conversaAberta })
/** No aplicativo, o botão voltar fecha a conversa antes de sair da partida. */
let camadaDaConversa = null
function conversaAberta(sim) {
  if (sim) camadaDaConversa = pilha.abrir(() => conversa.fechar())
  else pilha.retirar(camadaDaConversa)
}
/** No computador, a coluna da direita; no celular, some e deixa o placar no pé e a conversa por cima. */
const lado = h('aside', { id: 'lado' }, placar, conversa.painel)
/** Recado abaixo da ação; os de recusa saem em vermelho. */
const avisar = (texto, recusa = false) => {
  aviso.textContent = texto
  aviso.classList.toggle('recusa', recusa)
}
const relogio = h('strong', { className: 'relogio' })
const barra = h('div', { className: 'barra', 'aria-hidden': 'true' }, h('i'))
const progresso = h('p', { className: 'fraco progresso' })
const som = h('button', { type: 'button', className: 'som', onclick: () => { mudarSom(); drawSound() } })
function drawSound() {
  som.replaceChildren(sino(somLigado()))
  som.setAttribute('aria-label', somLigado() ? 'Desligar o som' : 'Ligar o som')
  som.title = som.getAttribute('aria-label')
}
drawSound()
/** Todo mundo que já apareceu na sala, com um lugar fixo que dá a cor. Inclui quem saiu. */
const vistos = new Map()
/** Fase desenhada e quanto tempo ela tinha, para a barra. */
let cena = { chave: '', total: 1 }

let ws = null
let failures = 0
let me = null
let game = null
/** Relógio do servidor menos o do aparelho. */
let skew = 0
let draft = ''
/** A frase foi mandada e o servidor ainda não respondeu. */
let mandando = false
/** Última rodada anunciada, para uma reconexão não tocar de novo. */
let anunciada = ''

function play() {
  entrarNaPartida()
  mostrar(logo(), h('p', { role: 'status' }, 'Entrando numa sala...'))
  connect()
}

function connect() {
  const destino = new URLSearchParams(grupo === null ? { sala } : { sala, grupo })
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?${destino}`)
  ws = socket
  socket.onmessage = (e) => ws === socket && receive(JSON.parse(e.data))
  socket.onclose = async (e) => {
    if (ws !== socket) return
    game = null
    if (e.code === 4001) return showStopped('O jogo foi aberto em outra aba ou aparelho.')
    if (e.code === 4003) return showBlocked()
    if (e.code === 4002) return showStopped('Você saiu da sala por ficar parado.')
    if (e.code === 4005) return showFull()
    const wait = Math.min(8, 2 ** failures++)
    mostrar(logo(), h('p', { role: 'status' }, 'Conexão perdida. Tentando voltar...'))
    // Se a sessão acabou, insistir não adianta: volta para o login.
    const session = await api('GET', '/api/eu').catch(() => null)
    if (ws !== socket) return
    if (session?.status === 401) return showLogin()
    const user = session?.ok ? await session.json() : null
    if (user?.bloqueado) return showBlocked()
    if (user?.aceitar) return showTermos()
    setTimeout(() => ws === socket && connect(), wait * 1000)
  }
}

function showBlocked() {
  naAbaJogar()
  pronto = false
  mostrar(logo(), h('p', {}, BLOQUEADO), h('a', { href: '/regras-do-chat' }, 'Ver as regras do chat'))
}

const showFull = () => mostrar(
  logo(),
  h('p', {}, 'Esta sala está cheia: cabem 8 pessoas.'),
  h('button', { className: 'principal', onclick: play }, 'Tentar de novo'),
  h('button', { className: 'secundario', onclick: () => jogarEm(false) }, 'Jogar em uma sala aberta'))

function showStopped(text) {
  mostrar(logo(), h('p', {}, text), h('button', { className: 'principal', onclick: play }, 'Voltar ao jogo'))
}

const CONTAS = {
  nome: () => 'Você joga só com o nome, neste aparelho.',
  email: ({ email }) => `Cadastro com ${email}, neste aparelho.`,
  google: () => 'Conta Google ligada: seu nome vale em qualquer aparelho.',
}

/** O lugar na partida fica guardado por um minuto, como na troca de sala. */
async function minhaConta() {
  const res = await api('GET', '/api/conta').catch(() => null)
  if (!res?.ok) return avisar('Não foi possível abrir sua conta. Tente de novo.', true)
  const conta = await res.json()
  largar()
  mostrar(logo(), h('h2', {}, 'Minha conta'), ...daConta(conta))
}

function daConta(conta) {
  const error = h('p', { role: 'alert' })
  const encerrar = async (method, path, pergunta, sim) => {
    if (!(await perguntar(pergunta, sim))) return
    const fim = await api(method, path).catch(() => null)
    if (fim?.ok) return showLogin()
    error.textContent = 'Não deu certo. Tente de novo.'
  }
  const nome = textForm('Seu nome', noApp ? 'Salvar nome' : 'Salvar e voltar ao jogo', async (apelido) => {
    const salvo = await api('PUT', '/api/apelido', { apelido }).catch(() => null)
    if (salvo?.ok && !noApp) return play()
    if (salvo?.ok) {
      const botao = nome.querySelector('.principal')
      botao.textContent = 'Nome salvo!'
      setTimeout(() => { botao.textContent = 'Salvar nome' }, 2_500)
      // O Acrotime do dia pode ter sido aberto sem nome.
      telaDoDia = null
      return
    }
    return salvo?.status === 400 ? MOTIVOS[(await salvo.json()).motivo] : 'Não foi possível salvar. Tente de novo.'
  })
  nome.querySelector('input').value = conta.apelido ?? ''
  return [
    h('p', {}, CONTAS[conta.tipo](conta)),
    nome,
    ...(conta.tipo === 'google' ? [] : [comGoogle('Ligue uma conta Google para usar seu nome em outro aparelho:')]),
    h('div', { className: 'conta' },
      h('button', { type: 'button', onclick: () => encerrar('POST', '/auth/sair', conta.tipo === 'google' ? 'Sair da conta em todos os aparelhos?' : 'Sem conta Google, não dá para voltar a este nome depois. Sair mesmo assim?', 'Sair') }, 'Sair'),
      h('button', { type: 'button', onclick: () => encerrar('DELETE', '/api/conta', 'Apagar sua conta? Seu nome e seu e-mail são apagados, e não dá para desfazer.', 'Apagar') }, 'Apagar minha conta')),
    error,
  ]
}

function largar() {
  const socket = ws
  ws = null
  game = null
  socket?.close(1000)
}

/** O lugar na sala antiga fica guardado por um minuto, então dá para voltar. */
function trocarSala() {
  largar()
  mostrar(
    logo(),
    h('form', { onsubmit: (e) => { e.preventDefault(); jogarEm(e.submitter?.name === 'amigos') } },
      h('section', {},
        salas(),
        h('button', { className: 'principal' }, 'Jogar'),
        botaoAmigos(),
        doDia(),
        h('p', { className: 'fraco' }, 'Seu lugar na partida que você deixou fica guardado por 1 minuto.'))),
  )
}

const send = (msg) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg))

function receive(msg) {
  for (const j of msg.jogadores ?? msg.estado?.jogadores ?? []) vistos.set(j.id, { ...j, lugar: vistos.get(j.id)?.lugar ?? vistos.size })
  for (const m of msg.mensagens ?? [])
    if (!vistos.has(m.autorId)) vistos.set(m.autorId, { id: m.autorId, apelido: m.apelido, robo: false, lugar: vistos.size })
  if (msg.agora) skew = msg.agora - Date.now()
  if (msg.tipo === 'estado') {
    failures = 0
    me = msg.voceId
    game = msg.estado
    mandando = false
    avisar('')
    conversa.comecar(me)
    app.replaceChildren(topo, acao, aviso, lado, conversa.janela)
    drawAll()
    return anunciar()
  }
  if (!game) return
  switch (msg.tipo) {
    case 'fase': {
      const nova = game.rodada !== msg.rodada
      const same = !nova && game.fase === msg.fase
      Object.assign(game, { fase: msg.fase, rodada: msg.rodada, terminaEm: msg.terminaEm, sigla: msg.sigla, tema: msg.tema })
      if (same) return
      avisar('')
      if (nova) {
        draft = ''
        mandando = false
        Object.assign(game, { podeEscrever: true, suaFrase: null, seuVoto: null, suaFraseId: null, frases: [], resultado: [], campeoes: [], melhorFrase: null })
      }
      drawAll()
      return anunciar()
    }
    case 'frase_aceita':
      game.suaFrase = msg.texto
      mandando = false
      avisar('')
      return drawAll()
    case 'frase_recusada':
      liberarEnvio()
      avisar(MOTIVOS[msg.motivo], true)
      return
    case 'votacao':
      Object.assign(game, { frases: msg.frases, suaFraseId: msg.suaFraseId })
      return drawAction()
    case 'voto_aceito':
      game.seuVoto = msg.fraseId
      for (const b of acao.querySelectorAll('[data-frase]')) b.setAttribute('aria-pressed', String(b.dataset.frase === msg.fraseId))
      return
    case 'progresso':
      progresso.textContent = `${msg.feitos} de ${msg.total} prontos`
      return
    case 'resultado':
      Object.assign(game, { resultado: msg.frases, jogadores: msg.jogadores })
      return drawAll()
    case 'podio':
      Object.assign(game, { campeoes: msg.campeoes, melhorFrase: msg.melhorFrase, jogadores: msg.jogadores })
      return drawAll()
    case 'jogadores':
      game.jogadores = msg.jogadores
      return drawPlayers()
    case 'conversa':
      return conversa.receber(msg.mensagens, msg.anteriores)
    case 'denuncia_recebida':
      conversa.denunciada(msg.jogadorId)
      // No celular a conversa pode estar fechada.
      return avisar('Denúncia enviada. Obrigado por avisar.')
    case 'conversa_recusada':
      return conversa.recusar(msg.motivo)
    case 'retomada':
      game.terminaEm = msg.terminaEm
      return
    case 'erro':
      liberarEnvio()
      avisar(ERROS[msg.codigo], true)
  }
}

/** A resposta foi uma recusa: dá para corrigir e mandar de novo. */
function liberarEnvio() {
  if (!mandando) return
  mandando = false
  if (game.fase === 'escrita' && !game.suaFrase) drawAction()
}

const TITULO = document.title
const calarTitulo = () => { document.title = TITULO }
document.addEventListener('visibilitychange', () => document.hidden || calarTitulo())

/** Começou uma rodada em que a pessoa escreve: som, vibração, destaque na tela e, com a aba escondida, aviso no título. */
function anunciar() {
  if (game.fase !== 'escrita') return calarTitulo()
  const rodada = `${game.rodada} ${game.sigla}`
  if (!game.podeEscrever || game.suaFrase || anunciada === rodada) return
  anunciada = rodada
  tocar()
  if (somLigado()) navigator.vibrate?.([120, 60, 120])
  if (document.hidden) document.title = `Rodada ${game.rodada}: sua vez de escrever!`
  topo.classList.remove('comecou')
  void topo.offsetWidth
  topo.classList.add('comecou')
}

function drawAll() {
  const chave = `${game.rodada} ${game.fase}`
  app.dataset.fase = game.fase
  const escrevendo = game.fase === 'escrita' && game.podeEscrever
  app.classList.toggle('escrevendo', escrevendo && game.suaFrase === null)
  app.classList.toggle('enviou', escrevendo && game.suaFrase !== null)
  if (cena.chave !== chave) {
    cena = { chave, total: Math.max(1, game.terminaEm - agora()) }
    scrollTo(0, 0)
  }
  conversa.fase(game.fase)
  progresso.textContent = ''
  drawTop()
  drawAction()
  drawPlayers()
}

/** Só o essencial: o tema da frase é o título. Enquanto a pessoa escreve, nada além dele e do tempo. */
function drawTop() {
  const escrevendo = app.classList.contains('escrevendo')
  const [dica, titulo] = {
    sorteio: ['', game.tema],
    escrita: [game.suaFrase ? 'Agora é esperar os outros' : '', game.tema],
    votacao: ['', game.tema],
    resultado: [game.tema, 'Quem escreveu o quê'],
    podio: ['Fim da partida', campeao()],
  }[game.fase]
  topo.replaceChildren(
    h('div', { className: 'linha' },
      h('span', {}, `Rodada ${game.rodada} de ${game.totalRodadas}${escrevendo ? '' : ` · ${FASES[game.fase]}`}`),
      h('span', { className: 'tempo' }, relogio, som)),
    barra,
    ...(escrevendo ? [] : [h('div', { className: 'linha' }, h('p', { className: 'dica' }, dica), progresso)]),
    h('h1', {}, titulo),
  )
  tickClock()
}

const nameOf = (id) => {
  const p = vistos.get(id)
  return p ? p.apelido + (p.robo ? ' (robô)' : '') : 'Quem já saiu'
}
const faceOf = (id) => rosto(vistos.get(id) ?? { lugar: 0, robo: false })

function campeao() {
  const names = game.campeoes.map(nameOf)
  if (names.length === 0) return 'Ninguém pontuou desta vez'
  return names.length === 1 ? `${names[0]} venceu a partida!` : `Empate! ${names.join(' e ')} dividem o título`
}

function drawAction() {
  const draw = { sorteio: drawn, escrita: writing, votacao: voting, resultado: results, podio: podium }[game.fase]
  acao.replaceChildren(...draw())
  crescer()
  // Quem está no meio de uma mensagem não pode ter o texto jogado na frase.
  if (!conversa.escrevendo()) acao.querySelector('textarea')?.focus({ preventScroll: true })
}

/** O campo tem a altura da frase, para ela aparecer inteira. */
function crescer() {
  const campo = document.getElementById('frase')
  if (!campo) return
  campo.style.height = 'auto'
  campo.style.height = `${campo.scrollHeight + campo.offsetHeight - campo.clientHeight}px`
}
addEventListener('resize', crescer)
document.fonts?.ready.then(crescer)

/** Só em sala que já estava aberta na versão anterior; dura no máximo 3 segundos. */
const drawn = () => [bilhetes(game.sigla)]

function writing() {
  if (!game.podeEscrever) return [bilhetes(game.sigla), h('p', { className: 'recado' }, ERROS.nao_pode_escrever)]
  if (game.suaFrase) {
    return [
      h('p', { className: 'sigla' }, game.sigla),
      h('div', { className: 'papel enviada', role: 'status' }, h('small', {}, 'Frase enviada'), h('strong', {}, game.suaFrase)),
      h('p', { className: 'recado' }, 'A votação começa quando todos enviarem ou o tempo acabar.'),
    ]
  }
  const pecas = h('ol', { className: 'bilhetes escrita', 'aria-label': `Sigla ${[...game.sigla].join(' ')}` })
  const falta = h('p', { id: 'falta', className: 'falta' })
  // Sem o mousedown, tocar no botão não tira o foco da frase: o teclado do celular fica aberto e o botão não
  // foge do dedo antes de o toque terminar.
  const enviar = h('button', { className: 'principal', onmousedown: (e) => e.preventDefault() }, mandando ? 'Enviando...' : 'Enviar frase')
  const campo = h('textarea', {
    id: 'frase', rows: 1, 'aria-label': 'Sua frase', autocomplete: 'off', enterKeyHint: 'send', 'aria-describedby': 'falta',
    placeholder: 'Escreva aqui...',
    value: draft,
    oninput: () => {
      draft = campo.value
      avisar('')
      ler()
      crescer()
    },
    onkeydown: (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      form.requestSubmit(enviar)
    },
  })
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault()
      if (enviar.disabled) return
      if (send({ tipo: 'enviar_frase', texto: campo.value }) === false) return avisar('Sem conexão. Tente de novo.', true)
      mandando = true
      enviar.disabled = true
      enviar.textContent = 'Enviando...'
    },
  }, campo, falta, enviar)
  const ler = () => {
    const { pecas: lidas, pronta, falta: texto } = lerFrase(campo.value, game.sigla)
    pecas.replaceChildren(...lidas.map((p, i) =>
      h('li', {}, h('span', { className: `bilhete ${p.estado}`, style: `--i:${i}` }, p.letra), h('small', {}, p.palavra || '\u00a0'))))
    falta.textContent = campo.value.trim() === '' ? '' : texto
    enviar.disabled = !pronta || mandando
  }
  ler()
  return [pecas, form]
}

function voting() {
  return [
    h('p', { className: 'sigla' }, game.sigla),
    h('ul', { className: 'papeis' }, ...game.frases.map((f, i) => {
      const own = f.id === game.suaFraseId
      return h('li', { style: `--i:${i}` }, h('button', {
        className: 'papel',
        disabled: own,
        'data-frase': f.id,
        'aria-pressed': String(f.id === game.seuVoto),
        onclick: () => send({ tipo: 'votar', fraseId: f.id }),
        'aria-keyshortcuts': String(i + 1),
      }, h('kbd', { 'aria-hidden': 'true' }, String(i + 1)), h('span', { className: 'texto' }, f.texto), own ? h('small', {}, 'a sua') : h('small', { className: 'voto' }, 'seu voto')))
    })),
  ]
}

function results() {
  if (game.resultado.length === 0) return [h('p', { className: 'recado' }, 'Ninguém enviou frase nesta rodada.')]
  const sorted = [...game.resultado].sort((a, b) => b.pontos - a.pontos || b.votos - a.votos)
  return [
    h('ol', { className: 'papeis revela' }, ...sorted.map((f, i) => {
      const tags = [f.maisVotada && 'mais votada', f.maisRapida && 'mais rápida', f.anulada && 'não votou, não pontua'].filter(Boolean)
      return h('li', { style: `--i:${i}` },
        h('div', { className: `papel${f.maisVotada ? ' vencedora' : ''}` },
          h('div', { className: 'linha' }, h('strong', {}, conversa.silenciado(f.autorId) ? ESCONDIDA : f.texto), h('span', { className: 'carimbo' }, `${f.votos} ${f.votos === 1 ? 'voto' : 'votos'}`)),
          h('div', { className: 'autor' }, faceOf(f.autorId), autorDe(f.autorId), h('b', {}, `+${f.pontos}`)),
          tags.length > 0 && h('p', { className: 'fraco' }, tags.join(' · '))))
    })),
  ]
}

const ESCONDIDA = 'Frase de alguém que você silenciou.'

/** O nome de outra pessoa abre Silenciar e Denunciar; o próprio e o de robô, não. */
function autorDe(id) {
  const p = vistos.get(id)
  if (!p || p.robo || id === me) return h('span', {}, nameOf(id))
  return h('button', { type: 'button', className: 'quem-escreveu', 'aria-label': `${p.apelido}: silenciar ou denunciar`, onclick: () => conversa.escolherAcao(id, p.apelido) }, p.apelido)
}

function podium() {
  return [
    game.campeoes.length > 0 && confete(),
    h('div', { className: 'podio' }, ...game.campeoes.map(faceOf)),
    game.melhorFrase && !conversa.silenciado(game.melhorFrase.autorId) && destaque(game.melhorFrase),
    h('p', { className: 'recado' }, 'A próxima partida começa sozinha.'),
  ].filter(Boolean)
}

/** A frase da partida. A imagem fica pronta antes do toque: o iPhone só abre o compartilhamento logo depois dele. */
function destaque(frase) {
  const minha = frase.autorId === me
  const botao = h('button', { type: 'button', className: 'principal', disabled: true }, 'Compartilhar')
  cartaz({ ...frase, autor: minha ? frase.apelido : null }).then((imagem) => {
    botao.disabled = false
    botao.onclick = async () => {
      if (await mandarCartaz(imagem)) botao.textContent = 'Imagem baixada!'
    }
  }).catch(() => botao.remove())
  return h('section', { className: 'destaque' },
    h('h2', {}, 'Frase da partida'),
    h('div', { className: 'papel vencedora' },
      h('small', {}, `${frase.sigla}: ${frase.tema}`),
      h('strong', {}, frase.texto),
      h('small', { className: 'de' }, minha ? 'Sua!' : 'De', !minha && autorDe(frase.autorId))),
    botao)
}

function drawPlayers() {
  const sorted = [...game.jogadores].sort((a, b) => b.pontos - a.pontos)
  placar.replaceChildren(
    h('h2', {}, 'Placar'),
    h('ol', {}, ...sorted.map((j) =>
      h('li', { className: j.conectado ? '' : 'caiu' },
        faceOf(j.id),
        h('span', { className: 'nome' }, j.apelido),
        h('span', { className: 'info' },
          h('span', { className: 'quem' }, j.id === me ? 'você' : j.robo ? 'robô' : j.conectado ? '' : 'caiu'),
          h('span', { className: 'pts' }, h('b', {}, String(j.pontos)), h('span', { className: 'unidade' }, ' pts')))))),
    conversa.botao,
    h('div', { className: 'trocar' },
      ...(grupo !== null ? [botaoConvidar('Convidar', 'convidar')] : noApp ? [] : [h('button', { type: 'button', onclick: trocarSala }, 'Jogar com amigos')]),
      ...(noApp
        ? [h('button', { type: 'button', onclick: () => irPara('jogar') }, 'Sair da sala')]
        : [h('button', { type: 'button', onclick: trocarSala }, 'Trocar de sala'), h('button', { type: 'button', onclick: minhaConta }, 'Minha conta')])),
  )
  // Sala cheia no celular: a fila rola para o lado, então começa mostrando você.
  const fila = placar.querySelector('ol')
  const eu = fila.children[sorted.findIndex((j) => j.id === me)]
  if (eu) fila.scrollLeft = eu.offsetLeft - (fila.clientWidth - eu.offsetWidth) / 2
}

const agora = () => Date.now() + skew

function tickClock() {
  if (!game) return
  const falta = Math.max(0, game.terminaEm - agora())
  relogio.textContent = `${Math.ceil(falta / 1000)} s`
  // Se o prazo cresceu (volta depois de uma queda), a barra acompanha.
  cena.total = Math.max(cena.total, falta)
  barra.firstChild.style.width = `${(falta / cena.total) * 100}%`
  topo.classList.toggle('pressa', COM_PRESSA.includes(game.fase) && falta <= 10_000)
}
setInterval(tickClock, 250)

/** No computador, a tecla do número escrito no papel vota nele. */
addEventListener('keydown', (e) => {
  if (game?.fase !== 'votacao' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return
  if (e.target instanceof HTMLInputElement) return
  acao.querySelector(`[aria-keyshortcuts="${e.key}"]:not(:disabled)`)?.click()
})

/** Celular com o teclado aberto: sobra pouca altura, então a tela mostra só o essencial. */
function teclado() {
  if (!visualViewport) return
  app.classList.toggle('teclado',
    document.activeElement?.id === 'frase' && visualViewport.width < 600 && visualViewport.height < 540)
  crescer()
}
visualViewport?.addEventListener('resize', teclado)
addEventListener('focusin', teclado)
// Espera o toque terminar: se a tela mudasse já, o botão sairia de baixo do dedo.
addEventListener('focusout', () => setTimeout(teclado, 300))

if (noApp) {
  // As páginas do site mandam para cá com o endereço delas depois do #.
  const pedido = location.hash.slice(1)
  history.replaceState(history.state, '', location.pathname + location.search)
  montarCasca(irPara)
  marcarAba(aba)
  if (pedido === '/dia') irPara('dia')
  else {
    start()
    if (Object.hasOwn(LEITURAS, pedido)) ler(pedido)
  }
  // Voltou depois de um tempo: a sigla do dia pode ser outra.
  let escondido = 0
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) escondido = Date.now()
    else if (aba === 'dia' && !partida && Date.now() - escondido > 300_000 && !telaDoDia?.querySelector('textarea')?.value.trim()) mostrarDia(telaDoDia)
  })
} else start()
