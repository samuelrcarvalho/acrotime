import type { LanguagePack } from './lang/types'

/** Espaços reduzidos a um, sem caracteres de controle ou invisíveis, em NFC. */
export function clean(s: string): string {
  return s.replace(/\s+/gu, ' ').replace(/\p{C}/gu, '').replace(/ +/g, ' ').trim().normalize('NFC')
}

/** Tamanho em caracteres Unicode, não em unidades UTF-16. */
export function lengthOf(s: string): number {
  return [...s].length
}

/** Minúsculas e sem acento: "Água" vira "agua". */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Coração de texto e número em emoji: têm algarismo, mas são enfeite. */
const DECORATION = /<3|[\d#*]\uFE0F?\u20E3/gu

/** Palavras como foram escritas, sem a pontuação das bordas. */
export function words(s: string): string[] {
  return clean(s)
    .replace(DECORATION, ' ')
    .split(/[\s,;:.!?…/–—]+/u)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => w !== '')
}

export function hasBlockedTerm(s: string, pack: LanguagePack): boolean {
  const blocked = new Set(pack.blockedTerms.map(normalize))
  return words(s).some((w) => blocked.has(normalize(w)))
}

/** Mantém o acento de propósito: "e" é ignorada, "é" não. */
export function isIgnored(word: string, pack: LanguagePack): boolean {
  return pack.ignoredWords.includes(word.toLowerCase())
}
