// Cliente mínimo do AcroTime, só para jogar e testar. Texto de jogador entra sempre por textContent.

const MOTIVOS = {
  vazia: 'Escreva uma frase.',
  longa: 'Frase longa demais: o limite é 120 caracteres.',
  bloqueada: 'Essa frase tem uma palavra que não é aceita.',
  nao_comeca_com_letra: 'Toda palavra precisa começar com letra.',
  ignoradas_demais: 'Tem palavrinhas demais ("de", "o", "que"...).',
  iniciais: 'As iniciais não formam a sigla. "De", "o", "que" e afins não contam.',
  tamanho: 'O apelido precisa ter de 3 a 16 caracteres.',
  bloqueado: 'Esse apelido não é aceito.',
}
const ERROS = {
  mensagem_invalida: 'O servidor não entendeu a mensagem.',
  fora_de_fase: 'O tempo dessa fase já acabou.',
  nao_pode_escrever: 'Você entrou no meio: escreve a partir da próxima rodada.',
  voto_invalido: 'Esse voto não vale.',
  muitas_mensagens: 'Calma! Espere uns segundos e tente de novo.',
}
const FASES = { sorteio: 'Prepare-se', escrita: 'Escreva', votacao: 'Vote', resultado: 'Resultado', podio: 'Fim da partida' }

const app = document.getElementById('app')

/** Cria um elemento. Filhos que são texto viram nós de texto, nunca HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k in el) el[k] = v
    else el.setAttribute(k, v)
  }
  el.append(...children.filter((c) => c !== null && c !== false))
  return el
}

const api = (method, path, body) =>
  fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })

// --- entrada ---

async function start() {
  const res = await api('GET', '/api/eu')
  if (!res.ok) return showLogin()
  proceed(await res.json())
}

const proceed = (user) => (user.apelido === null ? showNick() : play())

function textForm(label, button, onSubmit) {
  const input = h('input', { 'aria-label': label, placeholder: label, required: true, maxLength: 40 })
  const error = h('p', { role: 'alert' })
  return h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault()
        error.textContent = (await onSubmit(input.value)) ?? ''
      },
    },
    h('section', {}, input, h('button', {}, button), error),
  )
}

async function showLogin() {
  const config = await (await api('GET', '/api/config')).json()
  const google = h('div')
  const error = h('p', { role: 'alert' })
  app.replaceChildren(
    h('h1', {}, 'AcroTime'),
    h('p', {}, 'Sai uma sigla e um tema. Você escreve uma frase com as iniciais, todos votam, e a melhor leva a rodada.'),
    google,
    error,
  )
  if (config.loginDev)
    app.append(
      textForm('Nome (login de desenvolvimento)', 'Entrar', async (nome) => {
        const res = await api('POST', '/auth/dev', { nome })
        if (!res.ok) return 'Não foi possível entrar.'
        proceed(await res.json())
      }),
    )
  if (config.googleClientId) {
    const script = h('script', { src: 'https://accounts.google.com/gsi/client', async: true })
    script.onload = () => {
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: async ({ credential }) => {
          const res = await api('POST', '/auth/google', { credential })
          if (res.ok) proceed(await res.json())
          else error.textContent = 'O Google não confirmou o login. Tente de novo.'
        },
      })
      window.google.accounts.id.renderButton(google, { locale: 'pt-BR' })
    }
    document.head.append(script)
  }
}

function showNick() {
  app.replaceChildren(
    h('h1', {}, 'Como quer ser chamado?'),
    textForm('Apelido', 'Jogar', async (apelido) => {
      const res = await api('PUT', '/api/apelido', { apelido })
      if (res.ok) return play()
      return res.status === 400 ? MOTIVOS[(await res.json()).motivo] : 'Não foi possível salvar.'
    }),
  )
}

// --- jogo ---

const topo = h('section', { id: 'topo' })
const acao = h('section', { id: 'acao' })
const aviso = h('p', { id: 'aviso', role: 'status' })
const placar = h('section', { id: 'placar' })
const relogio = h('span', { className: 'relogio' })

let ws = null
let failures = 0
let me = null
let game = null
/** Relógio do servidor menos o do aparelho. */
let skew = 0
let draft = ''

function play() {
  app.replaceChildren(h('p', {}, 'Entrando numa sala...'))
  connect()
}

function connect() {
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
  ws = socket
  socket.onmessage = (e) => receive(JSON.parse(e.data))
  socket.onclose = async (e) => {
    if (ws !== socket) return
    game = null
    if (e.code === 4001) return showStopped('O jogo foi aberto em outra aba ou aparelho.')
    if (e.code === 4002) return showStopped('Você saiu da sala por ficar parado.')
    const wait = Math.min(8, 2 ** failures++)
    app.replaceChildren(h('p', { role: 'status' }, 'Conexão perdida. Tentando voltar...'))
    // Se a sessão acabou, insistir não adianta: volta para o login.
    const session = await api('GET', '/api/eu').catch(() => null)
    if (session?.status === 401) return showLogin()
    setTimeout(() => ws === socket && connect(), wait * 1000)
  }
}

function showStopped(text) {
  app.replaceChildren(h('p', {}, text), h('button', { onclick: play }, 'Voltar ao jogo'))
}

const send = (msg) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg))

function receive(msg) {
  if (msg.agora) skew = msg.agora - Date.now()
  if (msg.tipo === 'estado') {
    failures = 0
    me = msg.voceId
    game = msg.estado
    aviso.textContent = ''
    app.replaceChildren(topo, acao, aviso, placar)
    return drawAll()
  }
  if (!game) return
  switch (msg.tipo) {
    case 'fase': {
      const same = game.fase === msg.fase && game.rodada === msg.rodada
      Object.assign(game, { fase: msg.fase, rodada: msg.rodada, terminaEm: msg.terminaEm, sigla: msg.sigla, tema: msg.tema })
      if (same) return
      aviso.textContent = ''
      if (msg.fase === 'sorteio') {
        draft = ''
        Object.assign(game, { podeEscrever: true, suaFrase: null, seuVoto: null, suaFraseId: null, frases: [], resultado: [], campeoes: [] })
      }
      return drawAll()
    }
    case 'frase_aceita':
      game.suaFrase = msg.texto
      aviso.textContent = 'Frase enviada. Dá para trocar enquanto houver tempo.'
      return
    case 'frase_recusada':
      aviso.textContent = MOTIVOS[msg.motivo]
      return
    case 'votacao':
      Object.assign(game, { frases: msg.frases, suaFraseId: msg.suaFraseId })
      return drawAction()
    case 'voto_aceito':
      game.seuVoto = msg.fraseId
      return drawAction()
    case 'progresso':
      game.progresso = `${msg.feitos} de ${msg.total} prontos`
      return drawTop()
    case 'resultado':
      Object.assign(game, { resultado: msg.frases, jogadores: msg.jogadores })
      return drawAll()
    case 'podio':
      Object.assign(game, { campeoes: msg.campeoes, jogadores: msg.jogadores })
      return drawAll()
    case 'jogadores':
      game.jogadores = msg.jogadores
      return drawPlayers()
    case 'retomada':
      game.terminaEm = msg.terminaEm
      return
    case 'erro':
      aviso.textContent = ERROS[msg.codigo]
  }
}

function drawAll() {
  game.progresso = ''
  drawTop()
  drawAction()
  drawPlayers()
}

function drawTop() {
  topo.replaceChildren(
    h('div', { className: 'linha' }, h('span', {}, `Rodada ${game.rodada} de ${game.totalRodadas} · ${FASES[game.fase]}`), relogio),
    h('h1', { className: 'sigla' }, game.sigla),
    h('p', {}, `Tema: ${game.tema}`),
    h('p', { className: 'fraco' }, game.progresso || '\u00a0'),
  )
  tickClock()
}

const nameOf = (id) => {
  const p = game.jogadores.find((j) => j.id === id)
  return p ? p.apelido + (p.robo ? ' (robô)' : '') : 'Quem já saiu'
}

function drawAction() {
  const draw = { sorteio: () => [], escrita: writing, votacao: voting, resultado: results, podio: podium }[game.fase]
  acao.replaceChildren(...draw())
  acao.querySelector('input')?.focus()
}

function writing() {
  if (!game.podeEscrever) return [h('p', {}, ERROS.nao_pode_escrever)]
  const input = h('input', {
    'aria-label': 'Sua frase',
    placeholder: `Uma frase com ${game.sigla.split('').join(' ')}`,
    maxLength: 120,
    autocomplete: 'off',
    value: draft || game.suaFrase || '',
    oninput: () => (draft = input.value),
  })
  const onsubmit = (e) => {
    e.preventDefault()
    send({ tipo: 'enviar_frase', texto: input.value })
  }
  return [h('form', { onsubmit }, h('section', {}, input, h('button', {}, 'Enviar')))]
}

function voting() {
  return [
    h('ul', {}, ...game.frases.map((f) => {
      const own = f.id === game.suaFraseId
      return h('li', {}, h('button', {
        disabled: own,
        'aria-pressed': String(f.id === game.seuVoto),
        onclick: () => send({ tipo: 'votar', fraseId: f.id }),
      }, own ? `${f.texto} (sua)` : f.texto))
    })),
  ]
}

function results() {
  if (game.resultado.length === 0) return [h('p', {}, 'Ninguém enviou frase nesta rodada.')]
  const sorted = [...game.resultado].sort((a, b) => b.pontos - a.pontos || b.votos - a.votos)
  return [
    h('ol', {}, ...sorted.map((f) => {
      const tags = [
        `${f.votos} ${f.votos === 1 ? 'voto' : 'votos'}`,
        f.maisVotada && 'mais votada',
        f.maisRapida && 'mais rápida',
        f.anulada && 'não votou, não pontua',
      ].filter(Boolean)
      return h('li', {},
        h('div', { className: 'linha' }, h('strong', {}, f.texto), h('span', {}, `+${f.pontos}`)),
        h('p', { className: 'fraco' }, `${nameOf(f.autorId)} · ${tags.join(' · ')}`))
    })),
  ]
}

function podium() {
  const names = game.campeoes.map(nameOf)
  const text = names.length === 0 ? 'Ninguém pontuou desta vez.'
    : names.length === 1 ? `${names[0]} venceu a partida!`
    : `Empate! ${names.join(' e ')} dividem o título.`
  return [h('h2', {}, text), h('p', {}, 'A próxima partida começa sozinha.')]
}

function drawPlayers() {
  const sorted = [...game.jogadores].sort((a, b) => b.pontos - a.pontos)
  placar.replaceChildren(
    h('h2', {}, 'Placar'),
    h('ol', {}, ...sorted.map((j) =>
      h('li', { className: 'linha' },
        h('span', {}, nameOf(j.id) + (j.id === me ? ' (você)' : '') + (j.conectado ? '' : ' · caiu')),
        h('span', {}, String(j.pontos))))),
  )
}

function tickClock() {
  if (game) relogio.textContent = `${Math.max(0, Math.ceil((game.terminaEm - Date.now() - skew) / 1000))} s`
}
setInterval(tickClock, 250)

start()
