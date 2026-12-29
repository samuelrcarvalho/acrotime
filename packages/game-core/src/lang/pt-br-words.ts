import type { LanguagePack } from './types'

const list = (words: string) => words.trim().split(/\s+/)
const letter = (s: string, a: string, v: string) => ({ s: list(s), a: list(a), v: list(v) })

/** Palavras dos robôs por inicial: substantivos, adjetivos e verbos no presente. */
export const ptBRWords: LanguagePack['botWords'] = {
  A: letter(
    'abacaxi abelha amigo anão aquário armário arroz astronauta avestruz avó azeitona azulejo abóbora',
    'alegre amarelo antigo assustado atrasado azedo ágil amassado',
    'abraça acorda adora alaga amassa arruma assa atrapalha avisa',
  ),
  B: letter(
    'balão banana barata batata bicicleta bigode bolo boneco borboleta botão brigadeiro bule buzina',
    'barato barulhento bonito bravo brilhante branco bobo bagunçado',
    'balança bate beija belisca berra bebe borda brinca busca',
  ),
  C: letter(
    'cabrito cachorro cadeira camelo caneca careca carteiro cavalo cebola chinelo chuveiro coruja cozinheiro',
    'calmo cansado careta cheiroso colorido curioso comprido crocante',
    'caça canta carrega chora chuta coça come conserta corre',
  ),
  D: letter(
    'dado dançarino dedo dentadura dentista detetive diamante dinossauro diretor disco domador dragão duende',
    'delicado dengoso desastrado desconfiado distraído doce dourado dramático',
    'dança decora deita derruba descobre desenha desmaia devora dorme',
  ),
  E: letter(
    'elefante elevador empada encanador enfermeiro escada escola escova esfirra espelho esquilo estátua ervilha',
    'elegante empolgado engraçado enorme enrolado esperto esquisito estranho',
    'embrulha empresta empurra encontra engole escorrega esconde espera espirra',
  ),
  F: letter(
    'faca fada família farofa feijão fantasma ferradura figurinha flauta foca fogão formiga frigideira',
    'falante famoso feliz fedido fino fofo frio furioso',
    'fabrica fala fareja ferve filma flutua foge frita fura',
  ),
  G: letter(
    'galinha galo garçom garfo gato gaveta geladeira gelatina girafa goiaba gravata grilo guarda-chuva',
    'gasto gelado generoso gentil gigante gordo grudento guloso',
    'ganha gargalha gasta gira gosta grava grita gruda guarda',
  ),
  H: letter(
    `hambúrguer hamster harpa helicóptero herói hiena hipnose hipopótamo história hóspede horta hospital hotel
     humorista hábito hélice hino hora hortelã`,
    'habilidoso heroico hesitante hilário honesto horroroso humilde',
    'habita herda hesita hiberna hidrata higieniza hipnotiza homenageia hospeda',
  ),
  I: letter(
    'iate iceberg ideia igreja iguana ilha ímã imperador império inseto inverno iogurte irmão isca',
    'idêntico ilustre imenso imóvel impaciente inquieto irritado invisível',
    'ignora ilumina imagina imita implora inala incomoda inventa irrita',
  ),
  J: letter(
    'jabuti jaca jacaré janela jangada jantar jaqueta jardim jarra javali jiboia joaninha joelho jornal juiz',
    'jeitoso jovem jururu justo juvenil jurássico',
    'janta jejua joga julga junta jura justifica jorra jardina',
  ),
  L: letter(
    'lagarta lagosta lâmpada lanterna lápis laranja leão leitão lençol lesma limão lobo luva',
    'largo lento leve limpo lindo lotado louco luminoso',
    'ladra lambe lança lava leva liga limpa lustra luta',
  ),
  M: letter(
    'macaco macarrão mágico mala mamão marreco martelo melancia mesa minhoca mochila morcego mosquito',
    'macio magro maluco manso medroso mimado misterioso molhado',
    'mama manda mastiga medita mente mergulha mistura morde muda',
  ),
  N: letter(
    'nabo namorado narina nariz navio neblina neném neta neve ninho noiva novela nuvem nadador',
    'notável natural nebuloso nervoso neutro nobre normal novo',
    'nada namora narra navega nega negocia nina nota numera',
  ),
  O: letter(
    'óculos oficina olho ombro omelete onça onda ônibus orelha orquestra osso ostra ovelha ovo',
    'obediente ocupado oco oleoso orgulhoso otimista ousado oval',
    'obedece observa ocupa odeia oferece olha opina ordena organiza',
  ),
  P: letter(
    'padeiro palhaço panela pão papagaio parafuso pastel pato peruca pijama pinguim pipoca polvo',
    'pálido pelado pequeno perdido perfumado pesado pontual preguiçoso',
    'paga paquera passeia pede penteia perde pinta procura pula',
  ),
  Q: letter(
    `quadrado quadril quadro qualidade quarentena quarteirão quarto quartzo queijo queixo quentão quiabo quibe
     quilo quilombo quimono quindim quintal quiosque quitanda quitute quiz`,
    'quebrado queimado quente quieto quadriculado queixoso',
    'quebra queima quer questiona quica quantifica qualifica',
  ),
  R: letter(
    'rabanete rádio rainha ralador raposa rato rede relógio repolho robô rolha roupa rinoceronte',
    'radiante raivoso rápido raro redondo resfriado risonho rouco',
    'rabisca rala rasga rebola reclama rema responde ri ronca',
  ),
  S: letter(
    'sabonete saci sacola salsicha sanfona sapato sapo sereia serrote sofá sogra sorvete sushi',
    'salgado sapeca seco sério simpático sincero sonolento surdo',
    'salta samba seca segura sente serra sobe sonha sopra',
  ),
  T: letter(
    'tamanduá tambor tapete tartaruga tatu telefone telhado tesoura tigre tijolo tomada torrada tubarão',
    'talentoso teimoso tímido torto tranquilo travado triste turbinado',
    'tapa tece telefona tempera tenta toca toma tosse tropeça',
  ),
  U: letter(
    `umbigo umidade unha unicórnio uniforme universo urso urna urtiga urubu usina utensílio uva uivo ukulele
     ultraje união urgência usuário`,
    'ultrapassado único unido urbano urgente usado útil',
    'uiva ultrapassa une unta urra usa utiliza',
  ),
  V: letter(
    'vaca vampiro vaqueiro vara vassoura vela ventilador verdura vestido viola violino viúva vulcão',
    'vaidoso valente vazio velho veloz verde vermelho violeta',
    'vacila varre vence vende ventila viaja vibra vigia voa',
  ),
  X: letter(
    `xadrez xale xampu xará xarope xaveco xaxado xaxim xepa xereta xerife xícara xilofone xilogravura
     xis xodó xote xucrute xeque xérox xiquexique xamã xilindró xingamento`,
    'xadrezado xaroposo xucro xexelento xeretado',
    'xaveca xereteia xinga xeroca xaxa xerocopia',
  ),
  Z: letter(
    `zabumba zagueiro zangão zebra zelador zepelim zero zíper zodíaco zona zoológico zumbi zunido zureta
     zinco zigue-zague zimbro zoeira zombaria`,
    'zangado zeloso zonzo zerado zoado',
    'zanga zarpa zela zera zoa zomba zumbe zune zapeia',
  ),
}
