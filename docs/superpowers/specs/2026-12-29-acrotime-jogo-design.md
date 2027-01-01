# AcroTime — desenho do jogo (MVP)

Data: 2026-12-29 · Status: aprovado; ajustes de planejamento na seção 8, a confirmar

Legenda: **[decidido]** = dito pelo dono do projeto. **[proposta]** = escolha minha
(Claude), ainda não confirmada; pode ser trocada sem refazer o desenho.

## 1. Intenção

Um jogo de siglas rápido, em tempo real, para qualquer pessoa. A cada rodada o jogo
sorteia uma sigla e um tema; cada jogador escreve uma frase cujas palavras começam com
as letras da sigla; todos votam na melhor; depois de algumas rodadas sai um campeão.

A pessoa entra logada, cai numa sala que já está rolando e joga na hora. Se faltar
gente, robôs completam a sala. O MVP precisa rodar no Cloudflare gastando o mínimo
possível. O jogo é original: usa a mecânica do gênero "jogo de siglas", sem copiar
nome, visual ou conteúdo de jogos existentes.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos do MVP**
- Partida completa jogável em tempo real, em português (pt-BR). [decidido]
- Entrar só com um nome, sem login; o Google fica pronto, mas desligado. [decidido na publicação]
- Entrada imediata numa sala pública; robôs completam quando falta gente. [decidido]
- Rodar no Cloudflare, de preferência dentro do plano gratuito. [decidido]
- Regras do jogo isoladas e prontas para receber o inglês em seguida e servir aos apps
  Android e iOS no futuro. [decidido o destino; a forma é proposta]

**Não-objetivos (ficam fora deste MVP)**
- Gamificação: ranking geral, níveis, conquistas, histórico de partidas. [decidido]
- Páginas, site e visual final. [decidido] Existe só um cliente web mínimo, sem
  acabamento, para conseguir jogar e testar. [proposta]
- Apps nativos e o conteúdo do pacote em inglês (a estrutura fica pronta).
- Salas privadas (feitas depois, §4.1), chat, robôs com IA, denúncia de jogadores, pagamentos.

**Anti-objetivos (seria fracasso mesmo funcionando)**
- Sala rodando e gastando sem nenhum humano dentro.
- Robô se passando por pessoa.
- Regras amarradas ao Cloudflare ou ao português, impedindo o reuso.

## 3. Regras do jogo

### 3.1 Partida [decidido: 5 a 10 rodadas e campeão no final; o resto é proposta]

- 6 rodadas, com a sigla crescendo: 4, 4, 6, 6, 8, 8 letras. [decidido]
- Campeão: o humano com mais pontos somados. Empate: mais votos recebidos na partida;
  depois, mais rodadas vencidas; persistindo, título dividido. Quem tem 0 ponto não
  é campeão: se nenhum humano pontuou, o pódio sai sem campeão.
- Depois do pódio (15 s) a sala começa outra partida sozinha, com quem ficou; todos os
  pontos zeram.

### 3.2 Fases de uma rodada [proposta]

| Fase | Duração | O que acontece |
|---|---|---|
| Escrita | 45 / 45 / 60 / 60 / 90 / 90 s (por rodada) | A rodada já abre aqui, com som e destaque. Cada um envia uma frase, que é definitiva; ninguém vê a dos outros. Enquanto escreve, a pessoa só vê rodada, tempo, tema, letras, frase e botão (no celular, sem placar). Depois de enviar, o relógio some e a pessoa espera. |
| Votação | 25 / 25 / 30 / 30 / 45 / 45 s (por rodada) | Frases em ordem embaralhada, sem autor. Um voto por jogador, nunca na própria; pode trocar até o fim, vale o último. |
| Resultado | 7 s | Revela autores, votos e pontos da rodada, e o placar da partida. |

- Encerramento antecipado: se todos os humanos conectados já enviaram (ou já votaram),
  a fase termina 3 s depois. Se quem tinha caído volta antes desse fim e ainda não agiu,
  vale de novo o prazo normal da fase. Com isso a partida dura no máximo cerca de 11 minutos e
  costuma durar menos.
- O servidor é a única autoridade sobre tempo e estado; o cliente só exibe.

### 3.3 Sorteio da sigla e do tema [proposta]

- Letras sorteadas com peso por idioma, conforme a frequência de palavras que começam
  com cada letra. No português K, W e Y ficam fora; X, Z, Q, H e U têm peso baixo.
- No máximo 2 letras iguais numa sigla.
- Tema sorteado de uma lista do idioma (cerca de 50 no início, por exemplo "Desculpas
  para chegar atrasado"), sem repetir dentro da partida. O tema orienta quem escreve e
  quem vota; o jogo não confere se a frase segue o tema.
- Universos [decidido]: assuntos com temas próprios (Escola de magia, Super-heróis,
  Futebol, Mundo Cristão, Tecnologia, Corrupção, Odontologia,
  Cinema, Música, Animais, Gastronomia e Viagens), sem marcas nem personagens
  de terceiros, porque o site vai ter propaganda. Na sala geral, metade dos
  sorteios sai deles. Na partida só o
  tema aparece, sem o nome do universo. Cada sala tem um símbolo (`simbolos.svg`); as criadas na
  administração usam um comum.
- Salas temáticas [decidido]: cada universo também é uma sala, só com os temas dele. A
  pessoa escolhe na entrada (a geral vem marcada) e pode trocar durante o jogo; o lugar na
  sala antiga fica guardado por 1 minuto. As salas não se misturam.
- Salas e temas também mudam na área administrativa (§4.4). O que vem no código é o ponto de partida.
  Hoje eles ficam no pacote do idioma; as regras só conhecem a lista que recebem e cada
  universo tem um id fixo, para a origem poder virar o banco de dados.

### 3.4 Conferência da frase

- Palavrinhas podem valer letra ou ser puladas, o que ajudar a fechar a sigla. [decidido]
  "Na festa da cidade" fecha NFDC e também FC.
- Lista inicial em português [proposta, ajustável como dado]: a, o, as, os, um, uma,
  uns, umas, de, do, da, dos, das, em, no, na, nos, nas, por, pelo, pela, pelos, pelas,
  para, pra, pro, com, ao, aos, à, às, e, ou, que.
- Lista inicial em inglês [proposta]: a, an, the, of, in, on, at, to, for, with, by,
  and, or, that.
- A frase é válida quando as iniciais das palavras, na ordem, puladas as palavrinhas que não ajudam, formam
  exatamente a sigla. Exemplo, sigla `CMSP`: "Comi o Macarrão de Sua Prima" vale.
- Normalização [proposta]: maiúsculas e minúsculas são equivalentes; acentos e cedilha
  são removidos na comparação (Á = A, Ç = C); pontuação nas bordas da palavra é
  ignorada; palavra com hífen conta como uma só, pela primeira letra (guarda-chuva = G).
- Limites [proposta]: até 120 caracteres; toda palavra que conta precisa começar com
  letra (números não valem); no máximo tantas palavras ignoradas quantas letras tem a
  sigla.
- Frase inválida é recusada na hora, com o motivo, e o jogador pode corrigir enquanto
  houver tempo. Frases iguais de jogadores diferentes são aceitas e aparecem separadas.

### 3.5 Pontuação (só dentro da partida) [proposta]

- 10 pontos por voto recebido.
- +20 para a frase mais votada da rodada (em empate, todas as empatadas ganham). Se
  nenhuma frase válida recebeu voto, ninguém ganha o bônus.
- +5 de rapidez: entre as frases que receberam pelo menos 1 voto, ganha a que foi
  enviada mais cedo.
- Quem enviou frase mas não votou perde os pontos daquela rodada. Isso desestimula
  ficar parado. Os votos que essa frase recebeu são anulados para tudo: não contam
  para "a mais votada", para o bônus de rapidez nem para os desempates do campeão. A
  mais votada é escolhida só entre as frases de quem votou.
- "Rodada vencida", usada no desempate, é a rodada em que o jogador levou o +20.

### 3.6 Casos de borda [proposta]

- Nenhuma frase enviada: pula votação, resultado mostra "ninguém enviou", ninguém pontua.
- Só uma frase: pula votação, o autor ganha 10 pontos.
- Entrou no meio: até a metade do tempo de escrita já escreve nessa rodada, e se a fase tinha
  sido encurtada o prazo normal volta. Depois disso, vota na rodada em andamento e escreve a
  partir da próxima; pontos contam dali.
- Caiu a conexão: lugar e pontos ficam guardados por 60 s; depois disso o jogador sai e
  perde os pontos da partida. Se ainda há outro humano conectado, a partida segue
  normalmente nesse intervalo.
- Caiu o último humano: a partida pausa. A sala guarda quanto tempo faltava na fase,
  cancela o avanço de fase e fica dormindo, sem robôs jogando. Se algum humano
  entrar em até 60 s, seja da partida ou novo, a fase retoma do ponto em que parou. Se for
  alguém novo e a fase for a escrita, já escreve nessa rodada, no tempo que restar. Passados 60 s, a
  partida é descartada.
- Mesma conta em duas abas ou aparelhos: a conexão nova substitui a antiga.
- Parado: humano que não envia nem vota por 2 rodadas seguidas é removido da sala.

## 4. Salas e robôs

### 4.1 Salas

- Salas públicas, separadas por idioma. No MVP só pt-BR. [proposta]
- Até 8 humanos por sala. Quem entra vai para a sala do idioma com mais humanos que
  ainda tenha vaga; se não houver, abre-se uma nova. [proposta]
- A sala só roda com pelo menos 1 humano conectado. Sem humanos, ela pausa por até
  60 s (ver 3.6) e depois descarta a partida. Quando um humano entra numa sala sem
  partida, começa uma nova na rodada 1, já com robôs. [proposta, apresentada e
  não contestada]

- Sala de amigos [decidido]: o link `/jogar?sala=<assunto>&grupo=<código>` é o convite. O código tem 10 caracteres
  sorteados no aparelho, não vence e leva sempre à mesma sala (`idioma:universo:~código`), fora do sorteio da Recepção
  e da contagem de "jogando". Mesmas regras e robôs. Cheia, fecha com o código 4005; convite estragado é recusado.
  Cada pessoa tem lugar em até 3 salas de amigos ao mesmo tempo, para ninguém gastar a cota abrindo salas.
- Contagem [decidido]: cada partida terminada soma em `contagem`, por dia: total, com 2 ou mais pessoas e, dessas,
  entre amigos. Só números; aparece em `/admin`.

- Frase da partida [decidido]: no pódio aparece a frase de gente mais votada (empate: mais pontos; depois, a primeira),
  com "Compartilhar". A imagem é feita no aparelho; o nome do autor só sai na que ele mesmo compartilha.

### 4.2 Robôs [decidido: só fazem número; o resto é proposta]

- A sala mantém no mínimo 4 jogadores: os robôs completam o que falta e saem conforme
  entram humanos. A troca acontece entre rodadas.
- Na lista de jogadores, no placar e no resultado aparecem sempre marcados como robôs.
  Na votação a frase do robô aparece sem autor, como todas as outras, e a marca de robô
  surge junto com os autores no resultado. Como a lista de jogadores mostra quantos
  robôs há na sala, ninguém é enganado, e o voto continua sendo pela frase.
- Frase: escrita por nós, com sentido próprio, mas sem compromisso com o tema. Um começo fecha
  4 letras e um final fecha mais 2 ou 4; todo final cabe depois de qualquer começo. Com robô na
  sala, a sigla sai das que têm frase pronta e não se repete na partida nem na seguinte; só com
  pessoas, o sorteio é livre. O molde com palavras soltas fica para sigla sem frase pronta. Sem IA.
- Cada robô recebe, no início da fase, um horário aleatório para enviar ou votar. Esses
  horários não geram alarmes próprios: sempre que a sala acorda (mensagem de um humano
  ou fim de fase), ela aplica as ações de robô cujo horário já passou. No fechamento da
  fase, inclusive no encerramento antecipado, todo robô pendente envia ou vota na hora.
  Assim os robôs sempre participam de toda rodada e a sala continua com um alarme por
  fase.
- Votam ao acaso, nunca em si mesmos. O voto do robô vale igual ao de um humano.
- Aparecem no placar, mas nunca são campeões.

### 4.3 Conversa da sala [decidido]

- Fica à direita, embaixo do placar, no computador; no celular abre por um botão ao lado
  do placar e fecha sozinha quando começa a escrita ou a votação.
- Para durante a votação e volta no resultado, para ninguém pedir voto nem dizer qual
  frase é a sua.
- Até 120 caracteres, com o mesmo filtro de termos das frases, sem links clicáveis e com
  limite de envios por pessoa, separado do limite do jogo.
- Quem entra vê as últimas 30 mensagens. Elas ficam só na sala e somem quando ela
  esvazia. São gravadas junto com a próxima mudança da partida, para não gastar a cota.
- Cada um pode silenciar alguém, só no próprio aparelho. Robôs não conversam.
- O nome da pessoa na conversa abre Silenciar e Denunciar (§4.4).

### 4.4 Denúncia e administração [decidido]

- Denúncia: cinco motivos fixos. A sala junta as últimas mensagens que ela mesma guarda, então quem
  denuncia não escolhe nem altera a prova. Uma denúncia aberta por par de pessoas. Some após 90 dias
  (tarefa diária). A tela não mostra quem denunciou.
- Bloqueio: vale para a pessoa, não para a rede. Fecha a conexão (código 4003) e recusa a volta.
  A sala confere de novo logo após a entrada e a cada troca de fase.
  Sem conta, quem apaga os dados do navegador consegue entrar com outro acesso.
- `/admin`: entrada com Google só para os e-mails do segredo `ADMIN_EMAILS`, conferidos a cada pedido.
  Cookie próprio, 12 horas, restrito a `/api/admin`. O repositório é público: e-mails nunca no código.
- Salas e temas: criar, editar e desligar. Só o que mudou fica no banco; o resto vem do pacote do
  idioma, que também vale se o banco falhar. Mudança vale no jogo em até um minuto e nas páginas em até seis. Mínimo de 7 temas
  ligados por sala; `#` no começo da linha desliga um tema.

### 4.5 Contas [decidido]

- Ter conta é opcional. Entra-se com o nome, com nome e e-mail ou com Google.
- O e-mail não é confirmado, então não abre conta existente e pode repetir. Vale só naquele aparelho. Fica na
  tabela `cadastros`. Confirmar por código exige envio de e-mail, que é pago; fica para depois.
- Google: guarda só o código (`sub`). Quem jogava sem conta mantém o nome ao ligar; se a conta já existia, vale
  a que existia. O bloqueio vai junto.
- "Minha conta": trocar nome, ligar o Google, sair e apagar. A conta Google apagada mantém só o vínculo com o
  código por até dois dias, ou enquanto houver denúncia ou bloqueio.
- Sessão: 30 dias, renovada a cada visita, até um ano. `usuarios.sessao` é a versão que vale: sair, apagar e ligar
  o Google mudam a versão, cancelam as cópias e fecham o jogo nas outras abas (código 4004). A sala confere a
  versão logo após a entrada e a cada troca de fase, como faz com os bloqueios.
- `trocas` leva para a conta Google uma denúncia feita ao código que a pessoa tinha antes.

### 4.6 Acrotime do dia [decidido]

- `/dia`: uma sigla de 4 letras e um tema por dia (horário de Brasília), iguais para todos, sem relógio e sem robôs.
  O primeiro acesso do dia sorteia; o tema não repete os dos últimos 30 dias.
- Uma frase por pessoa, com a mesma conferência do jogo. Basta ter nome.
- Votação: até 5 por dia, cada uma com até 4 frases sem autor, as menos mostradas primeiro, sem a própria e sem
  repetir. Precisa de pelo menos 2. Mostrada conta só quando a votação termina.
- Resultado no dia seguinte: 3 primeiras por votos ÷ vezes mostrada (empate: mais votos; depois, a mais antiga),
  com o nome. Sem voto nenhum, mostra as que existem, sem colocação.
- Denúncia de 2 pessoas esconde a frase até a administração manter, remover ou remover e bloquear.
- Frases somem em 30 dias ou com a conta; quem votou em qual não é guardado. Ao passar para a conta Google, vão junto.
- Limite por rede em `LIMITE_DIA`. Limitação conhecida: sem conta obrigatória, dá para votar de novo com outro nome.

### 4.7 Aceite e proteção [decidido]

- Ninguém entra em sala nem escreve a frase do dia sem aceitar os termos (`usuarios.termos_em`). Quem entra só com o
  nome aceita no próprio botão, com o aviso ao lado; quem já tinha conta ou entra com o Google vê uma tela.
- Silenciar e denunciar abrem pelo nome na conversa e embaixo da frase, no resultado e no pódio. Silenciar também
  esconde as frases. A denúncia leva a conversa e as frases da pessoa, inclusive as da rodada anterior.
- `/protecao-infantil` e `/apagar-conta` são exigências da Play Store.

## 5. Como é construído

### 5.1 Caminhos considerados

- **A. Uma "sala viva" por sala (Durable Object) com WebSocket.** Estado e relógio da
  sala num só lugar; fases disparadas por alarmes; a sala dorme entre eventos sem
  cobrar tempo de processamento. Contra: específico do Cloudflare.
- **B. Sem conexão permanente, cliente perguntando ao servidor a cada 1–2 s.** Mais
  simples, mas gera requisições e leituras de banco mesmo com todos parados, tem atraso
  visível e custa mais conforme cresce.
- Serviço de tempo real de terceiros: descartado por sair do Cloudflare e ter custo
  próprio.

**Escolhido: A.** [decidido]

### 5.2 Partes [proposta]

Tudo em TypeScript, num repositório só, com três pacotes:

1. **`game-core`** — regras puras, sem dependência de Cloudflare, rede ou relógio:
   sorteio (recebe a fonte de aleatoriedade), conferência da frase, pontuação, máquina
   de estados da partida (recebe eventos como "frase enviada" e "tempo esgotou" e
   devolve o novo estado e o que anunciar) e gerador de frases dos robôs. É o que o
   inglês e os apps reaproveitam.
2. **Pacotes de idioma** dentro do `game-core`, como dados: código do idioma, pesos das
   letras, palavras ignoradas, temas, banco de palavras e moldes dos robôs, nomes dos
   robôs e lista de termos bloqueados. Adicionar o inglês deve ser só adicionar dados.
3. **`server`** — um Worker do Cloudflare com:
   - **Sala** (Durable Object, armazenamento SQLite): guarda o estado da partida,
     aceita os WebSockets pela API de hibernação e agenda cada mudança de fase com
     alarme. Não usa `setTimeout`/`setInterval`, que impedem a sala de dormir. Como a
     memória é descartada ao dormir, o estado vive no armazenamento da sala.
   - **Recepção** (Durable Object, um por idioma): sabe quais salas existem e quantos
     humanos cada uma tem, e indica a sala para quem entra.
   - **Login**: o cliente obtém do Google um token de identidade; o Worker confere a
     assinatura e emite a própria sessão. Usuários ficam numa tabela D1 (identificador
     do Google, apelido, data de criação). Nada mais é guardado sobre o jogador.
     Por enquanto quem entra só escolhe um nome: recebe um código aleatório no lugar do
     identificador do Google e a mesma sessão. Entradas e conexões têm limite por rede.
   - **Cliente web mínimo** servido pelo mesmo Worker, só para jogar e testar.

- Apelido: no primeiro acesso o jogador escolhe um apelido de 3 a 16 caracteres; o nome
  da conta Google não é mostrado a outros jogadores. Apelidos não precisam ser únicos.
  [proposta]

### 5.2.1 Onde o MVP termina [proposta]

- O MVP está pronto quando uma partida completa roda na máquina local (`wrangler dev`),
  com os testes passando.
- Para isso existe um login de desenvolvimento, que cria uma sessão sem passar pelo
  Google. Ele só funciona quando uma variável de ambiente local o liga; em produção
  essa variável não existe e o caminho responde como inexistente. Os testes usam esse
  mesmo caminho.
- O login com Google real é implementado e testado com tokens simulados; a conferência
  ponta a ponta acontece na publicação.
- Publicar é a última etapa do plano e só acontece com o pedido do dono do projeto e
  os pré-requisitos da seção 6: inclui criar o banco D1, configurar segredos e
  cadastrar as origens autorizadas no Google.

### 5.2.2 O site em volta do jogo [decidido]

- O jogo fica em `/jogar`. O Worker monta as outras páginas a partir do pacote do idioma:
  `/`, `/salas/<id>`, `/como-jogar`, `/regras-do-chat`, `/privacidade`, `/termos` e
  `/sitemap.xml`. Assim os temas mostrados são sempre os do jogo.
- Jogar continua sem cadastro. A página inicial e as das salas têm uma amostra que confere
  a frase no próprio aparelho.
- Privacidade e termos ficam marcados como rascunho e fora dos buscadores enquanto não
  houver nome do responsável e contato (`src/site/textos.ts`).
- Os exemplos de frase são nossos e aparecem como exemplos. Frase de jogador só entra
  escolhida à mão, ou pelo resultado do Acrotime do dia (§4.6).
- Em seguida, nesta ordem: AdSense (nunca na
  escrita, na votação ou no chat); amigos e salas privadas. Assinatura está fora por enquanto.

### 5.2.3 Site instalável [decidido]

- Manifesto, ícones em `public/icones` e `sw.js`, que só mostra `/sem-conexao` quando a internet cai. Nada do jogo é
  guardado no aparelho, para uma versão velha nunca ficar no caminho.
- É a base do app Android (`android/`, pacote `br.com.tomzin.acrotime`), que abre este mesmo site em tela cheia. O
  vínculo entre os dois fica em `public/.well-known/assetlinks.json`; a chave de assinatura, fora do repositório.

### 5.2.4 Modo app [decidido]

- Vale só no aplicativo e no site instalado (`public/modo.js`, classe `no-app`). No navegador, o site não muda.
- Barra embaixo com Jogar, Do dia e Conta, escondida durante a partida. O app abre na escolha de sala, não direto numa
  partida; quem vem por convite entra direto.
- As páginas do site abrem dentro do jogo, sem menu nem rodapé (`casca.js`); abertas de fora, `entrada.js` manda para cá.
- O botão voltar fecha uma coisa por vez: conversa, partida, aba, leitura (`pilha.js`).
- Sem recarregar ao puxar, sem seleção de texto fora dos campos, e confirmações em janela do próprio jogo.
- As letras são servidas de `public/fontes`, no site todo, e não mais pelo Google.

### 5.3 Conversa entre cliente e sala [proposta]

Mensagens JSON pelo WebSocket. Esse conjunto é o contrato que os apps futuros seguem.

- Cliente → sala: `enviar_frase`, `votar`, `conversar`, `denunciar` (pessoa e motivo).
- Sala → cliente: `estado` (foto completa ao entrar ou reconectar), `fase` (nova fase,
  com horário de término), `frase_aceita` / `frase_recusada` (com motivo), `progresso`
  (quantos já enviaram ou votaram), `votacao` (frases sem autor), `resultado`
  (autores, marca de robô, votos, pontos, placar), `podio`, `jogadores` (entradas e
  saídas, com marca de robô), `retomada`, `voto_aceito`, `conversa` (mensagem nova ou, com `anteriores`, as
  últimas de antes da entrada), `conversa_recusada` (com motivo),
  `denuncia_recebida`, `erro`.
- A sala nunca envia a frase de um jogador a outro antes da votação, nem o autor antes
  do resultado.

### 5.4 Custo

Limites do plano gratuito conferidos na documentação do Cloudflare em 2026-12-29:

- Durable Objects: 100.000 requisições por dia e 13.000 GB-s de duração por dia (cerca
  de 28 horas de execução ativa somadas). Mensagens recebidas por WebSocket contam 1
  para cada 20. Sala dormindo não gasta duração.
- D1: 5 milhões de linhas lidas e 100.000 escritas por dia.
- Ao estourar um limite diário no plano gratuito, as operações falham até 00:00 UTC. O
  plano pago tem mínimo de US$ 5 por mês.

O jogo gera pouquíssimo tráfego por jogador (uma frase e um voto por rodada, mais um
alarme por fase, ou seja, 4 por rodada por sala), então a duração não preocupa. O limite que
aparece primeiro é o de linhas escritas no armazenamento das salas: 100.000 por dia,
contando cada gravação de estado e cada alarme agendado. Estimativa: perto de 100
linhas por partida, ou seja, na ordem de mil partidas por dia no plano gratuito.

### 5.5 Conteúdo impróprio [proposta]

Texto livre de desconhecidos em sala pública. Posição no MVP: lista de termos
bloqueados por idioma, aplicada à frase e ao apelido no envio, mais os limites de
tamanho. Denúncia, moderação humana e banimento são não-objetivos agora e precisam
entrar antes de divulgação ampla.

### 5.6 Testes [proposta]

- `game-core`: testes unitários cobrindo conferência de frase (acentos, hífen, palavras
  ignoradas, limites), sorteio, pontuação, casos de borda e a partida inteira simulada
  com relógio e aleatoriedade controlados.
- `server`: testes da Sala rodando no ambiente de testes do Cloudflare, com clientes
  simulados jogando uma partida completa.

### 5.7 Dependências previstas [proposta]

TypeScript, Wrangler, Vitest com o ambiente de testes de Workers, e uma biblioteca para
conferir o token do Google (por exemplo `jose`). Nenhum framework de interface.

## 6. Pré-requisitos que dependem do dono do projeto

- Conta Cloudflare onde publicar.
- Um "ID de cliente OAuth" criado no Google Cloud Console para o login com Google.

## 7. Deixado para quem for construir

- Estrutura interna de arquivos, nomes de funções e formato exato das tabelas.
- Redação das mensagens de erro e do conteúdo inicial (temas, banco de palavras, nomes
  de robôs, termos bloqueados), respeitando os mínimos acima.
- Formato da sessão emitida após o login.
- Aparência do cliente mínimo.

## 8. Ajustes feitos ao escrever o plano [proposta]

Mudam regras do texto aprovado e já estão incorporados acima:

1. O voto pode ser trocado até o fim da votação.
2. Pessoa nova que entra numa sala pausada retoma a partida em andamento.
3. Quem tem 0 ponto não é campeão.
4. Quem entra até a metade da escrita já escreve naquela rodada.
5. A mensagem `pausa` saiu (não há ninguém conectado para recebê-la); entraram
   `voto_aceito` e `erro`.
