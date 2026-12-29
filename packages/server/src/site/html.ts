const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]!)

/** Trecho já montado, que não passa de novo pelo escape. */
export class Html {
  constructor(private readonly source: string) {}
  toString = () => this.source
}

type Value = string | number | Html | null | readonly Value[]

const render = (v: Value): string => {
  if (v === null) return ''
  if (v instanceof Html) return v.toString()
  return typeof v === 'object' ? v.map(render).join('') : esc(String(v))
}

/** Tudo que entra num trecho é escapado, menos outro trecho. */
export const html = (parts: TemplateStringsArray, ...values: Value[]) =>
  new Html(parts.reduce((out, part, i) => out + render(values[i - 1]!) + part))
