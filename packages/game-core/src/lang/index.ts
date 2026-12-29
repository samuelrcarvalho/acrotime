import { ptBR } from './pt-br'
import type { LanguagePack } from './types'

const packs: Record<string, LanguagePack> = { [ptBR.code]: ptBR }

export function getPack(code: string): LanguagePack | null {
  return Object.hasOwn(packs, code) ? packs[code]! : null
}
