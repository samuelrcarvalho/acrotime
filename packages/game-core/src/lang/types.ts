/** s = substantivo, a = adjetivo, v = verbo na 3ª pessoa do presente. */
export type WordClass = 's' | 'a' | 'v'

/** Um assunto com temas próprios: vira sala temática e entra no sorteio da sala geral. */
export interface Universe {
  id: string
  name: string
  themes: string[]
}

/** Frases prontas dos robôs, pela sigla que fecham. Um final cabe depois de qualquer começo. */
export interface BotPhrases {
  heads: Record<string, string[]>
  tails: Record<string, string[]>
}

/** Tudo que muda de um idioma para outro. Um idioma novo é só um novo objeto destes. */
export interface LanguagePack {
  code: string
  /** Só as letras sorteáveis, maiúsculas e sem acento. */
  letterWeights: Record<string, number>
  ignoredWords: string[]
  /** Temas do dia a dia, sem universo. */
  themes: string[]
  universes: Universe[]
  botPhrases: BotPhrases
  /** Palavras soltas: só para sigla sem frase pronta. */
  botWords: Record<string, Record<WordClass, string[]>>
  /** Moldes de frase por tamanho de sigla. */
  botMolds: Record<number, WordClass[][]>
  botNames: string[]
  blockedTerms: string[]
}
