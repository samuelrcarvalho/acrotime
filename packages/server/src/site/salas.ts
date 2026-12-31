export interface Exemplo {
  sigla: string
  tema: string
  frase: string
}

export interface TextoDaSala {
  /** Título da página da sala. */
  titulo: string
  /** Linha curta do cartão. */
  resumo: string
  /** Apresentação; também é a descrição que aparece nos buscadores. */
  texto: string
  /** Sigla da amostra e uma frase que a resolve. O começo dela serve de sugestão no campo. */
  desafio: string
  dica: string
  /** Escritos por nós, não por jogadores. */
  exemplos: Exemplo[]
}

/** Exemplo da página inicial. */
export const ABERTURA = { desafio: 'ACRO', tema: 'Jogo on-line', dica: 'Acrotime: Criamos rápido, oba!' }

/** Texto de cada sala, pelo id do universo. Os temas vêm do pacote do idioma. */
export const SALAS: Record<string, TextoDaSala> = {
  geral: {
    titulo: 'Jogo de siglas com todos os assuntos',
    resumo: 'Todos os assuntos misturados',
    texto: 'A sala onde cabe de tudo: conselho de vó, regra absurda de condomínio e os temas das outras salas no meio. É onde costuma ter mais gente.',
    desafio: 'PCMG',
    dica: 'Perdi a chave no miolo do gato',
    exemplos: [
      { sigla: 'PCDM', tema: 'Superpoder inútil', frase: 'Prever chuva depois de molhado' },
      { sigla: 'CGAP', tema: 'Placa de trânsito estranha', frase: 'Cuidado: galinha atravessando de patins' },
      { sigla: 'LCMT', tema: 'Conselho de vó', frase: 'Leva casaco, menino teimoso' },
    ],
  },
  'escola-de-magia': {
    titulo: 'Jogo de siglas sobre escola de magia',
    resumo: 'Feitiços, corujas e poções',
    texto: 'Feitiço que sai pela culatra, coruja que erra o endereço e poção com ingrediente duvidoso. Para quem ainda espera a carta chegar.',
    desafio: 'VQFC',
    dica: 'Varinha quebrada faz cócegas',
    exemplos: [
      { sigla: 'SRFM', tema: 'Feitiço que só dá errado', frase: 'Sumiu a roupa, ficou o mago' },
      { sigla: 'MUDB', tema: 'Ingrediente estranho na aula de poções', frase: 'Meia usada do diretor barbudo' },
      { sigla: 'VLDF', tema: 'Bilhete que a coruja entregou na casa errada', frase: 'Volte logo, dragão fugiu' },
    ],
  },
  'super-herois': {
    titulo: 'Jogo de siglas sobre super-heróis',
    resumo: 'Capa, vilão e aluguel atrasado',
    texto: 'O lado que os quadrinhos não contam: uniforme que mancha, vilão que ninguém respeita e bico para pagar o aluguel.',
    desafio: 'SGPO',
    dica: 'Salvei o gato, perdi o ônibus',
    exemplos: [
      { sigla: 'CVMT', tema: 'Problema de lavar o uniforme em casa', frase: 'Capa vermelha manchou tudo' },
      { sigla: 'DSAD', tema: 'Vilão que ninguém leva a sério', frase: 'Doutor Soneca ataca devagar' },
      { sigla: 'EPVB', tema: 'Bico para pagar o aluguel', frase: 'Entrego pizza voando baixo' },
    ],
  },
  futebol: {
    titulo: 'Jogo de siglas sobre futebol',
    resumo: 'Pênalti, juiz e desculpa',
    texto: 'Pênalti perdido, juiz confuso e superstição de torcedor. Dá para jogar no intervalo e continuar discutindo depois.',
    desafio: 'GTPL',
    dica: 'Goleiro tropeçou na própria luva',
    exemplos: [
      { sigla: 'BMGM', tema: 'Desculpa para o pênalti perdido', frase: 'Bola murcha, grama molhada' },
      { sigla: 'CSSL', tema: 'Superstição para o Brasil ganhar', frase: 'Cueca da sorte sem lavar' },
      { sigla: 'NFLC', tema: 'O que o juiz viu no VAR', frase: 'Nada, faltou luz na cabine' },
    ],
  },
  'mundo-cristao': {
    titulo: 'Jogo de siglas do mundo cristão',
    resumo: 'Da arca de Noé ao almoço da igreja',
    texto: 'Humor leve, sem deboche da fé: o que a baleia achou de Jonas, o aviso no mural e o almoço depois do culto. Boa para o grupo de jovens.',
    desafio: 'CDSE',
    dica: 'Coral desafinou na segunda estrofe',
    exemplos: [
      { sigla: 'VSDI', tema: 'Aviso no mural da igreja', frase: 'Violão sumiu, devolva irmão' },
      { sigla: 'MOPT', tema: 'O que a baleia achou de Jonas', frase: 'Muito osso, pouco tempero' },
      { sigla: 'GDET', tema: 'Desculpa para chegar atrasado ao culto', frase: 'Galo dormiu, eu também' },
    ],
  },
  tecnologia: {
    titulo: 'Jogo de siglas sobre tecnologia',
    resumo: 'Senha, reunião e atualização',
    texto: 'Impressora com vontade própria, senha que ninguém deveria usar e reunião com a câmera desligada. Ideal para a pausa do pessoal do suporte.',
    desafio: 'SFCV',
    dica: 'Senha fraca, conta vazia',
    exemplos: [
      { sigla: 'PSPI', tema: 'Nome da rede de Wi-Fi do vizinho', frase: 'Pague sua própria internet' },
      { sigla: 'DRCS', tema: 'Mensagem de erro sincera', frase: 'Deu ruim, culpa sua' },
      { sigla: 'TCFL', tema: 'O que a impressora quer de verdade', frase: 'Tinta cara e férias longas' },
    ],
  },
  corrupcao: {
    titulo: 'Jogo de siglas sobre corrupção',
    resumo: 'Mala, cunhado e obra parada',
    texto: 'Obra que nunca termina, cargo para o cunhado e mala esquecida. Sátira sem nome de ninguém: por favor, não cite pessoas reais.',
    desafio: 'APMC',
    dica: 'Assessor perdeu a mala cheia',
    exemplos: [
      { sigla: 'SMNN', tema: 'O que tinha dentro da mala', frase: 'Só meias e notas novas' },
      { sigla: 'CFFD', tema: 'Nome da próxima operação policial', frase: 'Cunhado Feliz, Fase Dois' },
      { sigla: 'PTMR', tema: 'Obra que nunca ficou pronta', frase: 'Ponte termina no meio do rio' },
    ],
  },
  odontologia: {
    titulo: 'Jogo de siglas sobre odontologia',
    resumo: 'Motorzinho, orçamento e fio dental',
    texto: 'Uma sala só com temas de consultório. Boa para a turma da faculdade, da clínica ou para quem sobreviveu ao canal.',
    desafio: 'SMDC',
    dica: 'Siso malvado dói pra caramba',
    exemplos: [
      { sigla: 'NMCNA', tema: 'Reclamação do dente do siso', frase: 'Ninguém me convidou, nasci apertado' },
      { sigla: 'CDMA', tema: 'Medo secreto do dentista', frase: 'Criança com dente muito afiado' },
      { sigla: 'ASPN', tema: 'Slogan de clínica duvidosa', frase: 'Arrancamos sem perguntar nada' },
    ],
  },
  cinema: {
    titulo: 'Jogo de siglas sobre cinema',
    resumo: 'Pipoca, dublê e final estranho',
    texto: 'Final que ninguém pediu, dublê sem seguro e a pipoca mais cara da cidade. Para quem fica até o fim dos créditos.',
    desafio: 'DPMF',
    dica: 'Dormi profundamente no meio do filme',
    exemplos: [
      { sigla: 'OHCM', tema: 'Final alternativo que ninguém pediu', frase: 'O herói casou com o monstro' },
      { sigla: 'ACEB', tema: 'Desculpa para dormir no meio do filme', frase: 'A cadeira era boa' },
      { sigla: 'MSQC', tema: 'O que o monstro queria de verdade', frase: 'Monstro só queria carinho' },
    ],
  },
  musica: {
    titulo: 'Jogo de siglas sobre música',
    resumo: 'Refrão, karaokê e banda desfeita',
    texto: 'Refrão que gruda, karaokê sem afinação e banda que acabou por causa da louça. Cante baixo enquanto pensa.',
    desafio: 'VDSA',
    dica: 'Violão desafinado, sucesso absoluto',
    exemplos: [
      { sigla: 'BDCM', tema: 'Motivo do fim da banda', frase: 'Baterista dormiu com o microfone' },
      { sigla: 'MGTM', tema: 'Desculpa para desafinar no karaokê', frase: 'Minha garganta tem medo' },
      { sigla: 'EADS', tema: 'Playlist para lavar banheiro', frase: 'Espuma, água e dois sambas' },
    ],
  },
  animais: {
    titulo: 'Jogo de siglas sobre animais',
    resumo: 'Gato mandão, pombo e papagaio',
    texto: 'O que o gato reclama, o papagaio espalha e a galinha escreve para o fazendeiro. Bicho aqui tem opinião sobre tudo.',
    desafio: 'GMCS',
    dica: 'Gato manda, cachorro senta',
    exemplos: [
      { sigla: 'ESAF', tema: 'Desculpa do cachorro para o sofá rasgado', frase: 'Era só a fome' },
      { sigla: 'CNPO', tema: 'Bilhete da galinha para o fazendeiro', frase: 'Chega, não ponho ovo' },
      { sigla: 'OSEM', tema: 'Regra da casa segundo o gato', frase: 'O sofá é meu' },
    ],
  },
  gastronomia: {
    titulo: 'Jogo de siglas sobre gastronomia',
    resumo: 'Bolo solado, tempero e marmita',
    texto: 'Bolo que solou, segredo da sogra e nome chique para arroz com ovo. Melhor jogar depois do almoço.',
    desafio: 'SFPC',
    dica: 'Sal faltou, pimenta compensou',
    exemplos: [
      { sigla: 'LCMF', tema: 'Ingrediente secreto da sogra', frase: 'Louro, canela e muita fofoca' },
      { sigla: 'ACDF', tema: 'Motivo do bolo ter solado', frase: 'A curiosidade do forno' },
      { sigla: 'MQVN', tema: 'O que tem no pastel de vento', frase: 'Muito queijo, vento nenhum' },
    ],
  },
  viagens: {
    titulo: 'Jogo de siglas sobre viagens',
    resumo: 'Mala, atalho e pousada duvidosa',
    texto: 'Mala perdida, atalho do cunhado e pousada que só era bonita na foto. Dá para jogar no aeroporto, se o voo atrasar.',
    desafio: 'MPVF',
    dica: 'Mala perdida, viagem feliz',
    exemplos: [
      { sigla: 'CFSA', tema: 'Avaliação sincera de uma pousada', frase: 'Chuveiro frio, sapo amigável' },
      { sigla: 'OTFE', tema: 'Desculpa por perder o voo', frase: 'O táxi ficou enguiçado' },
      { sigla: 'VAPN', tema: 'O que o GPS falou por último', frase: 'Você acabou perdido novamente' },
    ],
  },
}

/** Desenho da sala em /simbolos.svg. Sala criada na administração usa um comum a todas. */
export const simboloDe = (id: string) => (Object.hasOwn(SALAS, id) ? id : 'padrao')
