import type { LanguagePack } from './types'

export const ptBR: LanguagePack = {
  code: 'pt-BR',
  letterWeights: {},
  ignoredWords: [
    'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas',
    'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
    'por', 'pelo', 'pela', 'pelos', 'pelas', 'para', 'pra', 'pro',
    'com', 'ao', 'aos', 'à', 'às', 'e', 'ou', 'que',
  ],
  themes: [],
  botWords: {},
  botMolds: {},
  botNames: [],
  // Lista de moderação: insultos e termos discriminatórios recusados em frases e apelidos.
  blockedTerms: [
    'arrombado', 'arrombada', 'babaca', 'bicha', 'boiola', 'boquete', 'buceta', 'cacete',
    'caralho', 'corno', 'cu', 'cuzão', 'desgraçado', 'desgraçada', 'fdp', 'foda', 'foder',
    'merda', 'mongol', 'mongoloide', 'otário', 'piranha',
    'piroca', 'porra', 'puta', 'putaria', 'puto', 'retardado', 'retardada', 'sapatão',
    'traveco', 'vadia', 'vagabunda', 'viado', 'xoxota',
  ],
}
