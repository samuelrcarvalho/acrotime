import { getPack, MAX_HUMANS, WRITE_MS } from '@acrotime/game-core'
import { html, type Html } from './html'
import { SALAS, type TextoDaSala } from './salas'
import { LEITURAS } from './textos'

const pack = getPack('pt-BR')!
/** A geral primeiro; as outras, na ordem do idioma. */
const salas = [
  { id: 'geral', nome: 'Sala geral', temas: pack.themes },
  ...pack.universes.map((u) => ({ id: u.id, nome: u.name, temas: u.themes })),
].map((sala) => ({ ...sala, texto: SALAS[sala.id]! }))
type Sala = (typeof salas)[number]

interface Pagina {
  titulo: string
  descricao: string
  corpo: Html
  /** Usa a amostra do jogo. */
  amostra?: boolean
  /** Fora dos buscadores. */
  oculta?: boolean
}

const rabisco = html`<svg viewBox="0 0 390 14" class="rabisco" aria-hidden="true" preserveAspectRatio="none"><path d="M4 8C80 2 130 12 200 7S320 3 386 8" fill="none" stroke="#d13a30" stroke-width="4" stroke-linecap="round"/></svg>`

const amostra = ({ desafio, dica }: TextoDaSala) => html`
<div class="amostra" data-sigla="${desafio}">
<div class="letras" role="img" aria-label="Sigla ${[...desafio].join(' ')}">${[...desafio].map((l) => html`<span class="letra">${l}</span>`)}</div>
<label for="amostra">Escreva uma frase com essas letras</label>
<input id="amostra" maxlength="120" autocomplete="off" placeholder="${dica.split(' ').slice(0, 3).join(' ')}…">
<p role="status">“De”, “o”, “que” e afins não contam.</p>
</div>`

const cartoes = (lista: Sala[]) => html`
<ul class="salas">${lista.map((s) => html`<li><a href="/salas/${s.id}">${s.nome}<small>${s.texto.resumo}</small></a></li>`)}</ul>`

const exemplos = ({ exemplos }: TextoDaSala) => html`
<section><h2>Exemplos de frase</h2>
<ul class="frases">${exemplos.map((e) => html`<li><b>${e.sigla}</b><p>${e.frase}</p><small class="fraco">Tema: ${e.tema}</small></li>`)}</ul></section>`

const inicio: Pagina = {
  titulo: 'AcroTime: jogo de siglas ao vivo e de graça',
  descricao: 'Sai uma sigla, você inventa a frase e todo mundo vota na melhor. Jogue siglas ao vivo com outras pessoas, de graça e sem cadastro.',
  amostra: true,
  corpo: html`
<section class="abre"><div>
<h1>Quatro letras, uma frase, muita risada</h1>${rabisco}
<p>Um jogo de siglas ao vivo, com gente de verdade. De graça e sem cadastro.</p>
<a class="principal" href="/jogar">Jogar agora</a>
</div>${amostra(SALAS.geral!)}</section>
<section><h2>Como funciona</h2>
<ol class="passos">
<li>Sai uma sigla e um tema<small>Cada letra é o começo de uma palavra.</small></li>
<li>Você escreve a sua frase<small>São ${WRITE_MS[0] / 1000} segundos nas primeiras rodadas.</small></li>
<li>Todo mundo vota na melhor<small>Sem saber de quem é. O autor aparece depois.</small></li>
</ol></section>
<section><h2>Escolha o assunto</h2>${cartoes(salas)}</section>
${exemplos(SALAS.geral!)}`,
}

const paginaDaSala = ({ id, nome, temas, texto }: Sala): Pagina => ({
  titulo: `${texto.titulo} | AcroTime`,
  descricao: texto.texto,
  amostra: true,
  corpo: html`
<section class="abre"><div>
<h1>${texto.titulo}</h1>${rabisco}
<p>${texto.texto}</p>
<a class="principal" href="/jogar?sala=${id}">Entrar na sala</a>
</div>${amostra(texto)}</section>
<section><h2>Alguns temas desta sala</h2>
<ul class="temas">${temas.slice(0, 8).map((t) => html`<li><span>${t}</span></li>`)}</ul></section>
${exemplos(texto)}
<section class="texto"><h2>Como é a sala ${nome}</h2>
<p>Você entra na hora, com até ${MAX_HUMANS} pessoas. Se faltar gente, robôs completam até alguém chegar, sempre marcados como robôs. Entre uma votação e outra dá para conversar com a sala. As regras completas estão em <a href="/como-jogar">como jogar</a>.</p></section>
<section><h2>Outras salas</h2>${cartoes(salas.filter((s) => s.id !== id))}</section>`,
})

const paginas = new Map<string, Pagina>([
  ['/', inicio],
  ...salas.map((s): [string, Pagina] => [`/salas/${s.id}`, paginaDaSala(s)]),
  ...Object.entries(LEITURAS).map(([path, l]): [string, Pagina] => [path, {
    titulo: `${l.titulo} | AcroTime`,
    descricao: l.descricao,
    oculta: l.rascunho,
    corpo: html`<article class="texto"><h1>${l.titulo}</h1>${l.corpo}</article>`,
  }]),
])

const naoExiste: Pagina = {
  titulo: 'Página não encontrada | AcroTime',
  descricao: 'Essa página não existe.',
  oculta: true,
  corpo: html`<article class="texto"><h1>Essa página não existe</h1><p>O endereço pode ter mudado. Escolha uma sala ou volte ao <a href="/">início</a>.</p>${cartoes(salas)}</article>`,
}

const documento = (p: Pagina, origin: string, path: string) => html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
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
<meta name="theme-color" content="#fdfdfb">
<link rel="icon" href="/icone.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat+Brush&amp;family=Patrick+Hand&amp;display=swap">
<link rel="stylesheet" href="/base.css">
<link rel="stylesheet" href="/site.css">
${p.amostra ? html`<script type="module" src="/demo.js"></script>` : null}
</head>
<body>
<main>
<header><a class="marca" href="/">AcroTime</a><nav aria-label="Principal"><a href="/como-jogar">Como jogar</a><a href="/jogar">Jogar</a></nav></header>
${p.corpo}
<footer><nav aria-label="Rodapé"><a href="/como-jogar">Como jogar</a><a href="/regras-do-chat">Regras do chat</a><a href="/privacidade">Privacidade</a><a href="/termos">Termos de uso</a></nav></footer>
</main>
</body>
</html>`

const mapa = (origin: string) => html`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...paginas.keys()].map((path) => html`<url><loc>${origin}${path}</loc></url>`)}</urlset>`

/** Páginas do site. O jogo em si é o arquivo estático /jogar. */
export function sitePage(req: Request): Response {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 404 })
  const { origin, pathname } = new URL(req.url)
  const reply = (body: Html, type: string, status = 200) =>
    new Response(req.method === 'HEAD' ? null : body.toString(), {
      status,
      headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store' },
    })
  if (pathname === '/sitemap.xml') return reply(mapa(origin), 'application/xml')
  const pagina = paginas.get(pathname)
  if (pagina) return reply(documento(pagina, origin, pathname), 'text/html')
  const semBarra = pathname.replace(/\/+$/, '')
  if (paginas.has(semBarra)) return Response.redirect(origin + semBarra, 301)
  return reply(documento(naoExiste, origin, pathname), 'text/html', 404)
}
