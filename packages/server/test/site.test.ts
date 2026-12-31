import { env } from 'cloudflare:workers'
import { checkPhrase, getPack } from '@acrotime/game-core'
import { describe, expect, test } from 'vitest'
import { esc, html } from '../src/site/html'
import { ABERTURA, SALAS, simboloDe } from '../src/site/salas'
import { call, ORIGIN } from './helpers'

const ptBR = getPack('pt-BR')!
const FIXAS = ['/', '/como-jogar', '/regras-do-chat', '/protecao-infantil', '/apagar-conta', '/privacidade', '/termos']
const caminhos = [...FIXAS, '/salas/geral', ...ptBR.universes.map((u) => `/salas/${u.id}`)]
const ler = async (path: string) => {
  const res = await call('GET', path)
  return { res, texto: await res.text() }
}

test('escapa tudo que não foi montado como HTML', () => {
  expect(esc(`<b a="1">'&`)).toBe('&lt;b a=&quot;1&quot;&gt;&#39;&amp;')
  expect(String(html`<p>${'<i>'}${html`<b>${1}</b>`}${[html`<u></u>`, '&']}</p>`)).toBe('<p>&lt;i&gt;<b>1</b><u></u>&amp;</p>')
})

test('cada página tem título, descrição, endereço próprio e um só h1', async () => {
  const titulos = new Set<string>()
  const descricoes = new Set<string>()
  for (const path of caminhos) {
    const { res, texto } = await ler(path)
    expect(res.status, path).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
    titulos.add(texto.match(/<title>(.+?)<\/title>/)![1]!)
    descricoes.add(texto.match(/<meta name="description" content="(.+?)"/)![1]!)
    expect(texto).toContain(`<link rel="canonical" href="${ORIGIN}${path}"`)
    expect(texto.match(/<h1/g), path).toHaveLength(1)
  }
  expect(titulos.size).toBe(caminhos.length)
  expect(descricoes.size).toBe(caminhos.length)
})

test('nenhum link interno está quebrado', async () => {
  for (const path of caminhos) {
    const { texto } = await ler(path)
    for (const [, href] of texto.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      const res = await call('GET', href!)
      const ok = res.status === 200 || (await env.ASSETS.fetch(ORIGIN + href)).status === 200
      expect(ok, `${path} -> ${href}`).toBe(true)
    }
  }
})

describe('salas', () => {
  test('toda sala tem texto e exemplos que valem no jogo', () => {
    expect(Object.keys(SALAS).sort()).toEqual(['geral', ...ptBR.universes.map((u) => u.id)].sort())
    for (const [id, s] of Object.entries(SALAS)) {
      const temas = id === 'geral' ? ptBR.themes : ptBR.universes.find((u) => u.id === id)!.themes
      expect(s.exemplos.length, id).toBeGreaterThanOrEqual(3)
      for (const e of [...s.exemplos, { ...s.exemplos[0]!, sigla: s.desafio, frase: s.dica }]) {
        expect(checkPhrase(e.frase, e.sigla, ptBR), `${id}: ${e.frase}`).toMatchObject({ ok: true })
        expect(temas, id).toContain(e.tema)
      }
    }
  })

  test('o exemplo da página inicial vale no jogo', () => {
    expect(checkPhrase(ABERTURA.dica, ABERTURA.desafio, ptBR)).toMatchObject({ ok: true })
  })

  test('cada sala tem o próprio símbolo, e sala criada na administração usa o padrão', async () => {
    const desenhos = await (await env.ASSETS.fetch(`${ORIGIN}/simbolos.svg`)).text()
    for (const id of [...Object.keys(SALAS), 'padrao']) expect(desenhos, id).toContain(`<symbol id="${id}"`)
    const inicio = (await ler('/')).texto
    for (const id of Object.keys(SALAS)) expect(inicio, id).toContain(`/simbolos.svg#${id}"`)
    expect(simboloDe('cozinha-da-vo')).toBe('padrao')
    expect(simboloDe('constructor')).toBe('padrao')
  })

  test('o botão leva ao jogo já na sala certa', async () => {
    expect((await ler('/salas/odontologia')).texto).toContain('href="/jogar?sala=odontologia"')
  })
})

test('página que não existe responde 404 com caminho de volta; API continua sem corpo', async () => {
  for (const path of ['/nada', '/salas/harry-potter', '/salas/', '/salas/constructor']) {
    const { res, texto } = await ler(path)
    expect(res.status, path).toBe(404)
    expect(texto).toContain('href="/"')
  }
  for (const path of ['/api/nada', '/auth/nada']) expect((await ler(path)).texto).toBe('')
})

test('barra no fim leva ao endereço sem barra', async () => {
  const res = await call('GET', '/como-jogar/')
  expect(res.status).toBe(301)
  expect(res.headers.get('location')).toBe(`${ORIGIN}/como-jogar`)
  expect((await call('GET', '//evil.test/')).headers.get('location') ?? ORIGIN).toMatch(new RegExp(`^${ORIGIN}`))
})

test('mapa do site lista todas as páginas', async () => {
  const { res, texto } = await ler('/sitemap.xml')
  expect(res.headers.get('content-type')).toContain('xml')
  for (const path of caminhos) expect(texto).toContain(`<loc>${ORIGIN}${path}</loc>`)
})
