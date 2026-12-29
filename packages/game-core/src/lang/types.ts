/** s = substantivo, a = adjetivo, v = verbo na 3ª pessoa do presente. */
export type WordClass = 's' | 'a' | 'v'

/** Tudo que muda de um idioma para outro. Um idioma novo é só um novo objeto destes. */
export interface LanguagePack {
  code: string
  /** Só as letras sorteáveis, maiúsculas e sem acento. */
  letterWeights: Record<string, number>
  ignoredWords: string[]
  themes: string[]
  botWords: Record<string, Record<WordClass, string[]>>
  /** Moldes de frase por tamanho de sigla. */
  botMolds: Record<number, WordClass[][]>
  botNames: string[]
  blockedTerms: string[]
}
