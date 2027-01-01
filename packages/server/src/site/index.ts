import { MAX_HUMANS } from '@acrotime/game-core'
import { nomeOriginal, temasLigados, type Sala } from '../catalogo'
import { html, type Html } from './html'
import { ABERTURA, SALAS, simboloDe, type TextoDaSala } from './salas'
import { LEITURAS } from './textos'

/** Título e exemplos escritos para a sala. Sala criada na administração, ou que mudou de nome, não os tem. */
const proprio = (sala: Sala): TextoDaSala | null =>
  Object.hasOwn(SALAS, sala.id) && nomeOriginal(sala.id) === sala.nome ? SALAS[sala.id]! : null

interface Pagina {
  titulo: string
  descricao: string
  corpo: Html
  /** Usa a amostra do jogo. */
  amostra?: boolean
  /** Fora dos buscadores. */
  oculta?: boolean
}

const rabisco = html`<svg viewBox="0 0 390 14" class="rabisco" aria-hidden="true" preserveAspectRatio="none"><path d="M4 8C80 2 130 12 200 7S320 3 386 8" fill="none" stroke="#ffd400" stroke-width="4" stroke-linecap="round"/></svg>`

const amostra = ({ desafio, dica }: Pick<TextoDaSala, 'desafio' | 'dica'>) => html`
<div class="amostra" data-sigla="${desafio}">
<div class="letras" role="img" aria-label="Sigla ${[...desafio].join(' ')}">${[...desafio].map((l) => html`<span class="letra">${l}</span>`)}</div>
<label for="amostra">Escreva uma frase com essas letras</label>
<input id="amostra" maxlength="120" autocomplete="off" placeholder="${dica.split(' ').slice(0, 3).join(' ')}…">
<p role="status">As letras acendem enquanto você escreve.</p>
</div>`

const simbolo = (id: string) => html`<svg class="simbolo" aria-hidden="true"><use href="/simbolos.svg#${simboloDe(id)}"/></svg>`

const cartoes = (lista: Sala[]) => html`
<ul class="salas">${lista.map((s) => html`<li><a href="/salas/${s.id}">${simbolo(s.id)}<span>${s.nome}<small>${s.resumo}</small></span></a></li>`)}</ul>`

const exemplos = ({ exemplos }: TextoDaSala) => html`
<section><h2>Exemplos de frase</h2>
<ul class="frases">${exemplos.map((e) => html`<li><b>${e.sigla}</b><p>${e.frase}</p><small class="fraco">Tema: ${e.tema}</small></li>`)}</ul></section>`

const inicio = (salas: Sala[]): Pagina => ({
  titulo: 'AcroTime: jogo de siglas ao vivo e de graça',
  descricao: 'Sai uma sigla, você inventa a frase e todo mundo vota na melhor. Jogue siglas ao vivo com outras pessoas, de graça e sem cadastro.',
  amostra: true,
  corpo: html`
<section class="abre"><div>
<h1>A sigla é nossa. A graça é sua.</h1>${rabisco}
<p>Crie uma frase com as iniciais de cada letra e com o tema escolhido. Vote na melhor.</p>
<p class="modelo"><small>Exemplo, com o tema ${ABERTURA.tema}</small><br><b>${ABERTURA.desafio}</b><q>${ABERTURA.dica}</q></p>
<a class="principal" href="/jogar">Jogar agora</a>
</div>${amostra(ABERTURA)}</section>
<section><h2>Como funciona</h2>
<ol class="passos">
<li>Sorteia uma sigla e um tema.</li>
<li>Escreva a sua frase com as iniciais da sigla.</li>
<li>Todos votam na melhor, sem saber de quem é.<small>O autor aparece depois.</small></li>
</ol></section>
<section class="dia"><h2>Acrotime do dia</h2>
<p>Uma sigla por dia, igual para todo mundo e sem relógio. Escreva a sua frase, vote nas outras e volte amanhã para ver as três melhores.</p>
<a class="principal" href="/dia">Jogar a de hoje</a></section>
<section><h2>Escolha o assunto</h2>${cartoes(salas)}</section>
${exemplos(SALAS.geral!)}`,
})

function paginaDaSala(sala: Sala, salas: Sala[]): Pagina {
  const { id, nome, texto } = sala
  const escrito = proprio(sala)
  const titulo = escrito?.titulo ?? `Jogo de siglas: ${nome}`
  return {
    titulo: `${titulo} | AcroTime`,
    descricao: texto,
    amostra: true,
    corpo: html`
<section class="abre"><div>
${simbolo(id)}
<h1>${titulo}</h1>${rabisco}
<p>${texto}</p>
<a class="principal" href="/jogar?sala=${id}">Entrar na sala</a>
</div>${amostra(escrito ?? SALAS.geral!)}</section>
<section><h2>Alguns temas desta sala</h2>
<ul class="temas">${temasLigados(sala).slice(0, 8).map((t) => html`<li><span>${t}</span></li>`)}</ul></section>
${escrito && exemplos(escrito)}
<section class="texto"><h2>Como é a sala ${nome}</h2>
<p>Você entra na hora, com até ${MAX_HUMANS} pessoas. Se faltar gente, robôs completam até alguém chegar, sempre marcados como robôs. Entre uma votação e outra dá para conversar com a sala. As regras completas estão em <a href="/como-jogar">como jogar</a>.</p></section>
<section><h2>Outras salas</h2>${cartoes(salas.filter((s) => s.id !== id))}</section>`,
  }
}

const leituras = new Map<string, Pagina>(
  Object.entries(LEITURAS).map(([path, l]): [string, Pagina] => [path, {
    titulo: `${l.titulo} | AcroTime`,
    descricao: l.descricao,
    oculta: l.rascunho,
    corpo: html`<article class="texto"><h1>${l.titulo}</h1>${l.corpo}</article>`,
  }]))

function acharPagina(path: string, salas: Sala[]): Pagina | null {
  if (path === '/') return inicio(salas)
  const sala = salas.find((s) => path === `/salas/${s.id}`)
  return sala ? paginaDaSala(sala, salas) : (leituras.get(path) ?? null)
}

const naoExiste = (salas: Sala[]): Pagina => ({
  titulo: 'Página não encontrada | AcroTime',
  descricao: 'Essa página não existe.',
  oculta: true,
  corpo: html`<article class="texto"><h1>Essa página não existe</h1><p>O endereço pode ter mudado. Escolha uma sala ou volte ao <a href="/">início</a>.</p>${cartoes(salas)}</article>`,
})

const documento = (p: Pagina, origin: string, path: string) => html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script src="/entrada.js"></script>
<title>${p.titulo}</title>
<meta name="description" content="${p.descricao}">
${p.oculta ? html`<meta name="robots" content="noindex">` : null}
<link rel="canonical" href="${origin}${path}">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${p.titulo}">
<meta property="og:description" content="${p.descricao}">
<meta property="og:url" content="${origin}${path}">
<meta property="og:image" content="${origin}/cartao.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#1746a2">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icones/180.png">
<link rel="icon" href="/icone.svg" type="image/svg+xml">
<link rel="preload" href="/fontes/patrick-hand.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fontes/caveat-brush.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/base.css">
<link rel="stylesheet" href="/site.css">
<script type="module" src="/instalar.js"></script>
${p.amostra ? html`<script type="module" src="/demo.js"></script>` : null}
</head>
<body>
<main>
<header><a class="marca" href="/">AcroTime</a><nav aria-label="Principal"><a href="/como-jogar">Como jogar</a><a href="/jogar">Jogar</a></nav></header>
${p.corpo}
<footer><nav aria-label="Rodapé"><a href="/como-jogar">Como jogar</a><a href="/regras-do-chat">Regras do chat</a><a href="/privacidade">Privacidade</a><a href="/termos">Termos de uso</a><a href="/protecao-infantil">Proteção infantil</a></nav></footer>
</main>
</body>
</html>`

const mapa = (origin: string, paths: string[]) => html`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((path) => html`<url><loc>${origin}${path}</loc></url>`)}</urlset>`

/** Páginas do site. O jogo em si é o arquivo estático /jogar. */
export function sitePage(req: Request, todas: Sala[]): Response {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 404 })
  const { origin, pathname } = new URL(req.url)
  const salas = todas.filter((s) => s.ativa)
  const reply = (body: Html, type: string, status = 200) =>
    new Response(req.method === 'HEAD' ? null : body.toString(), {
      status,
      headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store' },
    })
  if (pathname === '/sitemap.xml') return reply(mapa(origin, ['/', '/dia', ...salas.map((s) => `/salas/${s.id}`), ...leituras.keys()]), 'application/xml')
  const pagina = acharPagina(pathname, salas)
  if (pagina) return reply(documento(pagina, origin, pathname), 'text/html')
  const semBarra = pathname.replace(/\/+$/, '')
  if (semBarra !== '' && acharPagina(semBarra, salas)) return Response.redirect(origin + semBarra, 301)
  return reply(documento(naoExiste(salas), origin, pathname), 'text/html', 404)
}
