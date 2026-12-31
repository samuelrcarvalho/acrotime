// O aviso que acompanha todo botão que cria uma conta ou libera a escrita.

import { h } from './dom.js'

export const aceite = (inicio) =>
  h('p', { className: 'fraco aceite' }, `${inicio}, você confirma que tem 13 anos ou mais e aceita os `,
    h('a', { href: '/termos', target: '_blank' }, 'Termos de uso'), ' e as ', h('a', { href: '/regras-do-chat', target: '_blank' }, 'Regras do chat'), '.')
