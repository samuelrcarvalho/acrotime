// Área administrativa. Cada pedido é conferido no servidor; esta página só mostra e envia.

import { h } from './dom.js'

const app = document.getElementById('admin')
const MOTIVOS = {
  ofensa: 'Ofensa, ameaça ou preconceito',
  sexual: 'Conteúdo sexual',
  dados: 'Pediu ou expôs dados pessoais',
  spam: 'Propaganda ou golpe',
  outro: 'Outro motivo',
}
const quando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const FALHA = 'Não deu certo. Confira a conexão e tente de novo.'

async function api(method, path, body) {
  try {
    return await fetch(`/api/admin/${path}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body && JSON.stringify(body),
    })
  } catch {
    return new Response(null, { status: 503 })
  }
}

const mostrar = (...filhos) => app.replaceChildren(...filhos)

async function abrir(aviso = '') {
  const res = await api('GET', 'painel')
  if (res.status === 401) return entrada()
  if (!res.ok) return mostrar(h('h1', {}, 'Administração'), h('p', { role: 'alert' }, FALHA), h('button', { type: 'button', onclick: () => abrir() }, 'Tentar de novo'))
  painel(await res.json(), aviso)
}

async function entrada() {
  const erro = h('p', { role: 'alert' })
  const google = h('div')
  const partes = [h('h1', {}, 'Administração do AcroTime'), h('p', {}, 'Entre com uma conta Google que seja administradora.'), google, erro]
  const entrar = async (corpo) => {
    erro.textContent = ''
    const res = await api('POST', 'entrar', corpo)
    if (res.ok) return abrir()
    erro.textContent = res.status === 403 ? 'Essa conta não é administradora.' : res.status === 429 ? 'Muitas tentativas. Espere um minuto.' : FALHA
  }
  mostrar(...partes)
  const res = await api('GET', 'config')
  if (!res.ok) return erro.append(FALHA)
  const config = await res.json()
  if (config.dev) {
    const email = h('input', { type: 'email', required: true, value: 'admin@teste.local' })
    app.append(h('form', { onsubmit: (e) => { e.preventDefault(); entrar({ dev: email.value }) } },
      h('label', {}, 'E-mail de teste (só existe neste computador)', email),
      h('div', {}, h('button', { className: 'forte' }, 'Entrar no teste'))))
  }
  if (config.googleClientId) {
    const script = h('script', { src: 'https://accounts.google.com/gsi/client', async: true })
    script.onload = () => {
      window.google.accounts.id.initialize({ client_id: config.googleClientId, callback: ({ credential }) => entrar({ credential }) })
      window.google.accounts.id.renderButton(google, { locale: 'pt-BR' })
    }
    script.onerror = () => erro.append('O botão do Google não carregou. Recarregue a página.')
    document.head.append(script)
  }
}

function painel({ email, denuncias, bloqueios, salas, movimento, frases }, aviso) {
  const nomeDaSala = (id) => salas.find((s) => s.id === id)?.nome ?? id
  const estado = h('p', { role: 'status' }, aviso)
  const erro = h('p', { role: 'alert' })
  /** Trava o botão até a resposta, para um toque duplo não valer por dois. */
  const agir = (texto, className, pergunta, pedido, feito) => {
    const botao = h('button', { type: 'button', className, onclick: async () => {
      if (pergunta && !confirm(pergunta)) return
      botao.disabled = true
      const res = await pedido()
      if (res.ok || res.status === 404) return abrir(res.ok ? feito : 'Isso já tinha sido resolvido.')
      if (res.status === 401) return entrada()
      botao.disabled = false
      erro.textContent = FALHA
      erro.scrollIntoView({ block: 'nearest' })
    } }, texto)
    return botao
  }

  const denuncia = (d) => h('article', { className: 'denuncia' },
    h('h3', {}, `${d.apelido}: ${MOTIVOS[d.motivo] ?? d.motivo}`),
    h('p', { className: 'fraco' }, `${nomeDaSala(d.sala)}, ${quando.format(d.criadaEm)}`),
    d.conversa.length > 0
      ? h('ol', { tabIndex: 0, 'aria-label': 'Conversa na hora da denúncia' }, ...d.conversa.map((m) =>
          h('li', { className: m.autorId === d.denunciadoId ? 'dela' : '' }, h('b', {}, `${m.apelido}: `), m.texto)))
      : h('p', {}, 'Não havia mensagens na conversa.'),
    h('div', { className: 'acoes' },
      agir(`Bloquear ${d.apelido}`, 'perigo', `Bloquear ${d.apelido}? A pessoa sai da partida e não entra mais com esse acesso.`,
        () => api('POST', 'denuncias', { id: d.id, acao: 'bloquear' }), `O acesso de ${d.apelido} foi bloqueado.`),
      agir('Arquivar sem bloquear', '', '', () => api('POST', 'denuncias', { id: d.id, acao: 'arquivar' }), 'Denúncia arquivada.')))

  const fraseDoDia = (f) => h('article', { className: 'denuncia' },
    h('h3', {}, f.texto),
    h('p', { className: 'fraco' }, `De ${f.apelido}, no dia ${f.dia.split('-').reverse().join('/')}. ${f.denuncias === 1 ? '1 pessoa denunciou' : `${f.denuncias} pessoas denunciaram`}${f.escondida ? '; a frase está escondida.' : '; a frase continua no ar.'}`),
    h('div', { className: 'acoes' },
      agir('Remover a frase', 'perigo', '', () => api('POST', 'frases', { id: f.id, acao: 'remover' }), 'A frase saiu do site.'),
      agir(`Remover e bloquear ${f.apelido}`, 'perigo', `Bloquear ${f.apelido}? A pessoa não entra mais com esse acesso.`,
        () => api('POST', 'frases', { id: f.id, acao: 'bloquear' }), `A frase saiu do site e o acesso de ${f.apelido} foi bloqueado.`),
      agir('Manter no ar', '', '', () => api('POST', 'frases', { id: f.id, acao: 'liberar' }), 'A frase fica no ar.')))

  const ligados = (s) => s.temas.filter((t) => !t.startsWith('#')).length
  mostrar(
    h('header', {}, h('h1', {}, 'Administração'), h('span', { className: 'fraco' }, email),
      h('button', { type: 'button', onclick: async () => { await api('POST', 'sair'); entrada() } }, 'Sair')),
    estado, erro,
    h('section', {}, h('h2', {}, `Denúncias (${denuncias.length})`),
      ...(denuncias.length > 0 ? denuncias.map(denuncia) : [h('p', {}, 'Nenhuma denúncia para ver.')])),
    h('section', {}, h('h2', {}, `Frases do dia denunciadas (${frases.length})`),
      ...(frases.length > 0 ? frases.map(fraseDoDia) : [h('p', {}, 'Nenhuma frase para ver.')])),
    h('section', {}, h('h2', {}, 'Pessoas bloqueadas'),
      bloqueios.length === 0 ? h('p', {}, 'Ninguém está bloqueado.') : h('ul', { className: 'lista' }, ...bloqueios.map((b) =>
        h('li', {}, h('span', {}, b.apelido, h('small', {}, `Desde ${quando.format(b.criadoEm)}`)),
          agir('Desbloquear', '', '', () => api('POST', 'desbloquear', { usuarioId: b.usuarioId }), `${b.apelido} pode jogar de novo.`))))),
    h('section', {}, h('h2', {}, 'Partidas terminadas'),
      movimento.length === 0 ? h('p', {}, 'Nenhuma partida terminou desde que a contagem começou.') : h('table', {},
        h('thead', {}, h('tr', {}, ...['Dia', 'Total', 'Com 2 ou mais pessoas', 'Dessas, entre amigos'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...movimento.map((m) => h('tr', {},
          h('th', { scope: 'row' }, m.dia.split('-').reverse().slice(0, 2).join('/')),
          ...[m.partidas, m.acompanhadas, m.entreAmigos].map((n) => h('td', {}, String(n)))))))),
    h('section', {}, h('h2', {}, 'Salas e temas'),
      h('div', {}, h('button', { type: 'button', className: 'forte', onclick: () => editar(null) }, 'Criar sala')),
      h('ul', { className: 'lista' }, ...salas.map((s) =>
        h('li', {}, h('span', {}, s.nome, h('small', {}, s.ativa ? `${ligados(s)} temas` : `Desligada, ${ligados(s)} temas`)),
          h('button', { type: 'button', 'aria-label': `Editar ${s.nome}`, onclick: () => editar(s) }, 'Editar'))))),
  )
  scrollTo(0, 0)
}

function editar(sala) {
  const nome = h('input', { value: sala?.nome ?? '', maxLength: 30, required: true })
  const resumo = h('input', { value: sala?.resumo ?? '', maxLength: 60, required: true })
  const texto = h('textarea', { value: sala?.texto ?? '', maxLength: 400, rows: 4, required: true })
  const temas = h('textarea', { value: (sala?.temas ?? []).join('\n'), rows: 16, required: true })
  const ativa = h('input', { type: 'checkbox', checked: sala?.ativa ?? true, disabled: sala?.id === 'geral' })
  const erro = h('p', { role: 'alert' })
  const salvar = h('button', { className: 'forte' }, 'Salvar')
  const valores = () => JSON.stringify([nome.value, resumo.value, texto.value, temas.value, ativa.checked])
  const inicial = valores()

  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault()
    salvar.disabled = true
    erro.textContent = ''
    const res = await api('PUT', 'salas', {
      id: sala?.id ?? null, versao: sala?.versao ?? 0, ativa: ativa.checked,
      nome: nome.value, resumo: resumo.value, texto: texto.value, temas: temas.value.split('\n'),
    })
    if (res.ok) return abrir(`Sala “${nome.value.trim()}” salva. No jogo, a mudança vale em até um minuto; nas páginas do site, em até seis.`)
    salvar.disabled = false
    erro.textContent = res.status === 401 ? 'Sua entrada venceu. Copie o que escreveu, recarregue a página e entre de novo.'
      : res.status === 400 || res.status === 409 ? (await res.json()).motivo : FALHA
  } },
    h('label', {}, 'Nome', nome),
    h('label', {}, 'Resumo (aparece no cartão da sala)', resumo),
    h('label', {}, 'Texto da página da sala', texto),
    h('label', {}, 'Temas, um por linha', h('small', { className: 'fraco' }, 'Para desligar um tema sem apagar, comece a linha com #. São precisos pelo menos 7 ligados.'), temas),
    h('label', { className: 'marca' }, ativa, sala?.id === 'geral' ? 'Ligada (a sala geral fica sempre ligada)' : 'Ligada: aparece no site e no jogo'),
    erro,
    h('div', { className: 'acoes' }, salvar,
      h('button', { type: 'button', onclick: () => { if (valores() === inicial || confirm('Sair sem salvar as mudanças?')) abrir() } }, 'Voltar')))
  mostrar(h('header', {}, h('h1', {}, sala ? `Editar ${sala.nome}` : 'Criar sala')), form)
  scrollTo(0, 0)
  nome.focus()
}

abrir()
