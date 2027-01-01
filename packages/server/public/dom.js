// Montagem de elementos. Filhos que são texto viram nós de texto, nunca HTML.

const adotar = (el, filhos) => {
  el.append(...filhos.filter((c) => c !== null && c !== false && c !== undefined))
  return el
}

export function h(tag, props = {}, ...filhos) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k in el) el[k] = v
    else el.setAttribute(k, v)
  }
  return adotar(el, filhos)
}

function s(tag, props = {}, ...filhos) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v)
  return adotar(el, filhos)
}

const CORES = ['#ffb3c7', '#a9e5a0', '#a8d0ff', '#ffd84d', '#d3b8ff', '#ffbd85', '#8fe0da', '#f2a7e8']

/** Gente tem rosto redondo; robô, cabeça quadrada com antena. */
export function rosto({ lugar, robo }) {
  const cor = CORES[lugar % CORES.length]
  const traco = { stroke: '#12307a', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
  const partes = robo
    ? [
        s('path', { d: 'M20 9V4', ...traco }),
        s('circle', { cx: 20, cy: 4, r: 2.5, fill: '#e2483d' }),
        s('rect', { x: 5, y: 9, width: 30, height: 27, rx: 4, fill: cor, ...traco }),
        s('path', { d: 'M12 17h5v5h-5zM23 17h5v5h-5z', fill: '#12307a' }),
        s('path', { d: 'M13 29h14', ...traco, 'stroke-dasharray': '2 4' }),
      ]
    : [
        s('path', { d: 'M20 3C31 2 38 10 37 20S30 37 20 37 3 31 3 20 10 4 20 3z', fill: cor, ...traco }),
        s('path', { d: 'M14 16v2M26 16v2', ...traco, 'stroke-width': 4 }),
        s('path', { d: 'M12 24q8 9 16 0', fill: 'none', ...traco }),
      ]
  return s('svg', { viewBox: '0 0 40 40', class: 'rosto', 'aria-hidden': 'true' }, ...partes)
}

/** Risco de caneta embaixo do logo. */
export const rabisco = () =>
  s('svg', { viewBox: '0 0 390 14', class: 'rabisco', 'aria-hidden': 'true', preserveAspectRatio: 'none' },
    s('path', { d: 'M4 8C80 2 130 12 200 7S320 3 386 8', fill: 'none', stroke: '#ffd400', 'stroke-width': 4, 'stroke-linecap': 'round' }))

/** Desenho da sala, o mesmo da página inicial. */
export const simbolo = (id) =>
  s('svg', { class: 'simbolo', 'aria-hidden': 'true' }, s('use', { href: `/simbolos.svg#${id}` }))

const ICONES = {
  jogar: 'M6 26l1-6L21 6q3-2 5 0t0 5L12 25zM18 9l5 5',
  dia: 'M5 8q11-2 22 0v19q-11 1-22 0zM5 14q11-1 22 0M11 4v6M21 4v6',
  conta: 'M16 15q5 0 5-5.500T16 4t-5 5.500T16 15zM5 28q1-9 11-9t11 9',
  voltar: 'M19 6 9 16l10 10',
}
/** Desenhos da barra do aplicativo. */
export const icone = (nome) =>
  s('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true' },
    s('path', { d: ICONES[nome], fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))

/** Sino do aviso sonoro, riscado quando está desligado. */
export const sino = (ligado) =>
  s('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true' },
    s('path', { d: 'M6 23c3-3 2-6 3-11 1-4 4-6 7-6s6 2 7 6c1 5 0 8 3 11zM13 26q3 4 6 0', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    !ligado && s('path', { d: 'M5 5 27 28', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round' }))

/** Papel picado do pódio. */
export const confete = () =>
  h('div', { className: 'confete', 'aria-hidden': 'true' },
    ...Array.from({ length: 36 }, (_, i) =>
      h('i', { style: `left:${(i * 37) % 100}%;background:${CORES[i % CORES.length]};animation-delay:${(i % 12) * 0.18}s;rotate:${i * 41}deg` })))
