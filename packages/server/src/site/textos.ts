import {
  ACRONYM_LENGTHS, CHAT_HISTORY, GRACE_MS, MAX_CHAT, MAX_HUMANS, MAX_PHRASE, MIN_PLAYERS, TOTAL_ROUNDS, VOTE_MS, WRITE_MS,
} from '@acrotime/game-core'
import { html, type Html } from './html'

/**
 * Quem responde pelo site e por onde falar com ele. Enquanto faltar um dos dois, privacidade e termos
 * aparecem marcados como rascunho e ficam fora dos buscadores.
 */
const RESPONSAVEL: string | null = 'Tomzin'
const CONTATO: string | null = 'acrotime@tomzin.com.br'
export const RASCUNHO = RESPONSAVEL === null || CONTATO === null

const ATUALIZADO = '1º de janeiro de 2027'
const responsavel = RESPONSAVEL ?? '[nome do responsável a definir]'
const contato = CONTATO ?? '[e-mail de contato a definir]'
const s = (ms: number) => ms / 1000
const aviso = RASCUNHO ? html`<p class="rascunho">Rascunho: este texto ainda vai ser revisado.</p>` : null

export interface Leitura {
  titulo: string
  descricao: string
  /** Texto que ainda depende de revisão. */
  rascunho?: boolean
  corpo: Html
}

export const LEITURAS: Record<string, Leitura> = {
  '/como-jogar': {
    titulo: 'Como jogar AcroTime',
    descricao: 'Regras do AcroTime: como a sigla vira frase, quanto tempo você tem, como funciona a votação e quantos pontos vale cada coisa.',
    corpo: html`
<p>Em cada rodada sai uma sigla e um tema. Você escreve uma frase em que cada palavra começa com uma letra da sigla, na ordem. Depois todo mundo vota na melhor.</p>
<h2>A frase</h2>
<ul>
<li>Com a sigla PCMG, vale “Perdi a Chave no Miolo do Gato”.</li>
<li>Palavrinhas como “de”, “o”, “na” e “que” podem valer letra: com a sigla NFDC, vale “Na Festa Da Cidade”. Se não ajudarem, podem aparecer no meio mesmo assim, sem exagerar.</li>
<li>Acento não atrapalha: “Água” serve para a letra A e “Ônibus”, para a letra O.</li>
<li>O limite é de ${MAX_PHRASE} caracteres. Depois de enviada, a frase não muda.</li>
<li>O tema é um empurrão. O jogo não confere se você seguiu; quem julga é quem vota.</li>
</ul>
<h2>A partida</h2>
<ul>
<li>São ${TOTAL_ROUNDS} rodadas. A sigla tem ${[...new Set(ACRONYM_LENGTHS)].join(', ').replace(/, (?=\d+$)/, ' ou ')} letras e cresce durante a partida.</li>
<li>Você tem de ${s(WRITE_MS[0])} a ${s(WRITE_MS.at(-1)!)} segundos para escrever e de ${s(VOTE_MS[0])} a ${s(VOTE_MS.at(-1)!)} para votar. Se todos terminam antes, a rodada anda.</li>
<li>Na votação ninguém sabe de quem é cada frase, e não dá para votar na sua.</li>
<li>Quem entra até a metade do tempo de escrita já escreve. Depois disso, vota e escreve a partir da rodada seguinte.</li>
</ul>
<h2>Os pontos</h2>
<ul>
<li>10 pontos por voto recebido.</li>
<li>Mais 20 para a frase mais votada.</li>
<li>Mais 5 para a mais rápida entre as que receberam voto.</li>
<li>Quem escreve e não vota fica sem os pontos da rodada.</li>
</ul>
<h2>As salas e os robôs</h2>
<p>Cabem até ${MAX_HUMANS} pessoas por sala. Quando há menos de ${MIN_PLAYERS} jogadores, robôs completam, sempre marcados como robôs. Eles escrevem, votam e pontuam, mas nunca são campeões. Se a sua conexão cair, o lugar fica guardado por ${s(GRACE_MS)} segundos.</p>
<h2>Jogar com amigos</h2>
<p>Escolha o assunto, toque em “Jogar com amigos” e mande o link. Só entra quem tiver o link, que não vence. A partida é igual à das salas abertas.</p>
<h2>Acrotime do dia</h2>
<p>Todo dia sai uma sigla de quatro letras, igual para todo mundo, na página <a href="/dia">Acrotime do dia</a>. Não tem relógio nem robô: você manda uma frase e vota em até cinco comparações. À meia-noite, no horário de Brasília, saem as três melhores. Vale a proporção: quantas vezes a frase foi escolhida entre as vezes em que apareceu para alguém.</p>
<a class="principal" href="/jogar">Jogar agora</a>`,
  },
  '/regras-do-chat': {
    titulo: 'Regras do chat',
    descricao: 'O que pode e o que não pode na conversa e nas frases do AcroTime, e como silenciar alguém.',
    corpo: html`
<p>A graça é jogar com desconhecidos sem ninguém estragar a sala. Isto vale para as mensagens, para as frases e para o seu nome.</p>
<h2>Não pode</h2>
<ul>
<li>Ofender, ameaçar ou perseguir alguém.</li>
<li>Preconceito de qualquer tipo.</li>
<li>Conteúdo sexual.</li>
<li>Qualquer forma de abuso ou exploração sexual de crianças e adolescentes. Veja a página de <a href="/protecao-infantil">proteção infantil</a>.</li>
<li>Pedir ou passar telefone, endereço, escola, senha ou qualquer dado pessoal, seu ou dos outros.</li>
<li>Propaganda, golpe ou a mesma mensagem muitas vezes.</li>
<li>Acusar ou expor pessoas reais.</li>
</ul>
<h2>Como a conversa funciona</h2>
<ul>
<li>Cada mensagem tem até ${MAX_CHAT} caracteres e passa por um filtro de palavras. O filtro é simples e não pega tudo.</li>
<li>A conversa para durante a votação, para ninguém pedir voto.</li>
<li>Quem entra vê as últimas ${CHAT_HISTORY} mensagens. Elas somem quando a sala esvazia.</li>
</ul>
<h2>Alguém passou do limite?</h2>
<p>Toque no nome da pessoa, na conversa ou embaixo da frase dela no resultado. <strong>Silenciar</strong> esconde as mensagens e as frases dela só para você. <strong>Denunciar</strong> envia as últimas mensagens da sala e as frases dessa pessoa para a nossa equipe, que pode bloquear a pessoa. Ela não fica sabendo quem denunciou.</p>`,
  },
  '/protecao-infantil': {
    titulo: 'Proteção infantil',
    descricao: 'O AcroTime proíbe abuso e exploração sexual de crianças e adolescentes. Veja como denunciar e o que fazemos.',
    rascunho: RASCUNHO,
    corpo: html`${aviso}
<p>O AcroTime tem tolerância zero com abuso e exploração sexual de crianças e adolescentes. Isto vale para frases, mensagens, nomes e qualquer contato feito por meio do jogo.</p>
<h2>É proibido</h2>
<ul>
<li>Publicar, pedir ou oferecer material de abuso sexual infantil, ou link para ele.</li>
<li>Falar de crianças ou adolescentes de forma sexual, mesmo em ficção ou piada.</li>
<li>Aliciar: ganhar a confiança de um menor com intenção sexual, pedir fotos, dados ou encontro.</li>
<li>Ameaçar ou chantagear um menor com imagens íntimas.</li>
</ul>
<h2>Como denunciar</h2>
<ul>
<li><strong>Na partida:</strong> toque no nome da pessoa, na conversa ou embaixo da frase dela no resultado, e escolha Denunciar.</li>
<li><strong>No Acrotime do dia:</strong> use o botão Denunciar embaixo da frase.</li>
<li><strong>Por e-mail:</strong> ${contato}. É também o contato para assuntos de segurança infantil.</li>
</ul>
<p>Se uma criança corre perigo agora, ligue 190. O Disque 100 recebe denúncias de violência contra crianças e adolescentes a qualquer hora.</p>
<h2>O que fazemos</h2>
<p>Removemos o conteúdo, bloqueamos quem publicou e comunicamos o caso às autoridades quando a lei exigir.</p>`,
  },
  '/apagar-conta': {
    titulo: 'Como apagar a conta',
    descricao: 'Passo a passo para apagar sua conta do AcroTime e os dados dela, com ou sem o aplicativo.',
    rascunho: RASCUNHO,
    corpo: html`${aviso}
<p>Você pode apagar sua conta do AcroTime quando quiser. Vale na hora e não dá para desfazer.</p>
<h2>Pelo jogo</h2>
<ol>
<li>Abra <a href="/jogar">o jogo</a> no mesmo aparelho e navegador em que você joga, ou entre com a sua conta Google.</li>
<li>Entre em uma sala e toque em <strong>Minha conta</strong>. Enquanto você escreve uma frase, o botão não aparece. No aplicativo, toque em <strong>Conta</strong>, na barra de baixo.</li>
<li>Toque em <strong>Apagar minha conta</strong> e confirme.</li>
</ol>
<h2>Sem abrir o jogo</h2>
<p>Escreva para ${contato} com o assunto “Apagar conta” e diga o nome que você usa no jogo. Se informou um e-mail, escreva a partir dele. Podemos fazer perguntas para confirmar que a conta é sua.</p>
<h2>O que é apagado</h2>
<ul>
<li>Seu nome, o e-mail informado e as suas frases do Acrotime do dia.</li>
</ul>
<h2>O que fica por um tempo</h2>
<ul>
<li>Denúncias, por até 90 dias, e bloqueios, enquanto valerem. Servem para proteger os outros jogadores.</li>
<li>O código da conta Google, sem o nome, por até dois dias, ou enquanto houver denúncia ou bloqueio.</li>
</ul>
<p>Mais detalhes na página de <a href="/privacidade">privacidade</a>.</p>`,
  },
  '/privacidade': {
    titulo: 'Privacidade',
    descricao: 'Quais dados o AcroTime guarda, por quanto tempo, com quem divide e como pedir para apagar.',
    rascunho: RASCUNHO,
    corpo: html`${aviso}
<p>Atualizado em ${ATUALIZADO}. Responsável pelos dados: ${responsavel}. Contato: ${contato}.</p>
<h2>O que guardamos</h2>
<ul>
<li><strong>Seu nome no jogo</strong>, um código aleatório que identifica você, a data em que entrou e a data em que aceitou os termos. Não pedimos nome verdadeiro nem telefone.</li>
<li><strong>Seu e-mail, só se você quiser informar.</strong> Serve para a gente saber quem joga e poder falar com você sobre o jogo. Não mandamos propaganda nem mostramos o e-mail a outros jogadores, e não conferimos se ele é seu.</li>
<li><strong>Sua conta Google, só se você entrar com ela.</strong> Guardamos o código que o Google dá à sua conta, para reconhecer você em outro aparelho. O Google também envia seu nome, e-mail e foto, que não guardamos.</li>
<li><strong>Um cookie de sessão</strong>, que serve para o jogo reconhecer você. Ele dura 30 dias, contados da sua última visita, e no máximo um ano. Sair cancela o acesso em todos os aparelhos.</li>
<li><strong>A última sala escolhida</strong>, só no seu aparelho.</li>
<li><strong>Frases, votos e mensagens da partida</strong>, apenas na sala. As frases são trocadas a cada rodada, e a conversa some quando a sala esvazia, a não ser que alguém denuncie.</li>
<li><strong>Acrotime do dia</strong>: a sua frase, ligada ao seu código, por 30 dias, ou até você apagar a conta. Se ela ficar entre as três melhores, aparece no site no dia seguinte com o seu nome no jogo, para qualquer visitante. Das votações, guardamos quais frases você já viu, por até dois dias, e não qual você escolheu.</li>
<li><strong>Denúncias de frases do dia</strong>: o código de quem denunciou, enquanto a frase existir.</li>
<li><strong>Denúncias na sala</strong>: o motivo, o código de quem denunciou, o nome e o código de quem foi denunciado, as últimas mensagens da sala, com o nome de quem escreveu, e as frases recentes de quem foi denunciado. Só a nossa equipe vê, e apagamos tudo depois de 90 dias.</li>
<li><strong>Quantas partidas terminam por dia</strong>, só em números, sem nada sobre quem jogou.</li>
<li><strong>Bloqueios</strong>: o nome e o código de quem foi impedido de jogar, enquanto o bloqueio valer.</li>
</ul>
<p>Os outros jogadores da sala veem o seu nome, as suas frases e as suas mensagens. Não escreva ali nada que queira manter em segredo.</p>
<h2>Seu endereço de internet</h2>
<p>Usamos o endereço IP para limitar entradas em excesso. O jogo não o grava junto com o seu nome. A Cloudflare, que hospeda o site, recebe o endereço de quem acessa e mantém registros técnicos por um período próprio.</p>
<h2>Outras empresas</h2>
<ul>
<li><strong>Cloudflare:</strong> hospeda o site, o jogo e os dados, que podem ficar em servidores fora do Brasil. Também usamos o Web Analytics da Cloudflare para contar visitas: ele registra dados como página aberta, site de origem, país e tipo de navegador.</li>
<li><strong>Google:</strong> fornece o botão de entrar com a conta Google. Recebe o seu endereço IP quando o botão carrega.</li>
</ul>
<p>Hoje não há propaganda, e não vendemos dados. Se isso mudar, esta página muda antes.</p>
<h2>Seus direitos</h2>
<p>Em <strong>Minha conta</strong>, dentro do jogo, você vê os seus dados, troca o nome e apaga a conta na hora. Veja <a href="/apagar-conta">como apagar a conta</a>. Também dá para pedir pelo contato acima. Seu nome, seu código e o e-mail informado ficam guardados até você apagar.</p>
<p>Apagar a conta apaga na hora as suas frases do dia, mas não as denúncias dos últimos 90 dias nem os bloqueios. O código da conta Google, sem o nome, fica guardado por até dois dias, para denúncias que ainda cheguem. Se a conta foi denunciada ou bloqueada, ele fica enquanto a denúncia ou o bloqueio existir. A lei que garante isso é a LGPD (Lei 13.709/2018).</p>
<h2>Crianças e adolescentes</h2>
<p>O AcroTime não é feito para menores de 13 anos. De 13 a 17, jogue com a autorização de um responsável. Se você é responsável por alguém que usou o jogo sem permissão, fale com a gente para apagarmos os dados.</p>`,
  },
  '/termos': {
    titulo: 'Termos de uso',
    descricao: 'As condições para jogar AcroTime: quem pode jogar, o que é proibido e do que cada um é responsável.',
    rascunho: RASCUNHO,
    corpo: html`${aviso}
<p>Atualizado em ${ATUALIZADO}. O AcroTime é mantido por ${responsavel}. Contato: ${contato}.</p>
<h2>Quem pode jogar</h2>
<p>Pessoas com 13 anos ou mais. De 13 a 17, com a autorização de um responsável.</p>
<h2>Sua conta</h2>
<p>Não é preciso ter conta. Se quiser, informe um e-mail ou entre com o Google. Use só um e-mail que seja seu. Você pode apagar a conta quando quiser, em Minha conta, dentro do jogo.</p>
<h2>O que você escreve</h2>
<ul>
<li>Você responde pelas suas frases, mensagens e pelo nome que escolher, e precisa seguir as <a href="/regras-do-chat">regras do chat</a>.</li>
<li>O que você escreve continua sendo seu. Você permite que a gente mostre isso aos jogadores da sala, porque o jogo depende disso.</li>
<li>No fim da partida, qualquer jogador da sala pode compartilhar uma imagem com a frase mais votada. O nome do autor só aparece na imagem que ele mesmo compartilha.</li>
<li>No Acrotime do dia, você permite que a frase apareça na votação, sem o seu nome, e no resultado, com o seu nome no jogo, para qualquer visitante. Frase denunciada por mais de uma pessoa fica escondida até a gente conferir.</li>
<li>Podemos remover conteúdo e impedir o acesso de quem desrespeitar as regras.</li>
</ul>
<h2>O que não vale</h2>
<p>Usar programas para jogar no seu lugar, tentar derrubar o serviço ou acessar dados de outras pessoas.</p>
<h2>O serviço</h2>
<p>O jogo é gratuito e pode mudar, ficar fora do ar ou acabar. Partidas e pontos não são guardados e não valem dinheiro.</p>
<h2>Seus dados</h2>
<p>Veja a página de <a href="/privacidade">privacidade</a>. Estes termos seguem as leis do Brasil.</p>`,
  },
}
