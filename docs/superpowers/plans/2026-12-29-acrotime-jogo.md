# AcroTime (jogo, MVP) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma partida completa de AcroTime em pt-BR, em tempo real, com robôs, rodando localmente com `wrangler dev` e testes passando.

**Architecture:** `game-core` é uma máquina de estados pura (estado + evento + contexto → novo estado + efeitos). A Sala (Durable Object) é uma casca: recebe WebSocket e alarme, chama `step`, grava o estado, envia os efeitos e agenda o próximo alarme. A Recepção (Durable Object por idioma) escolhe a sala; o Worker cuida de login, apelido e roteamento.

**Tech Stack:** TypeScript, npm workspaces, Cloudflare Workers, Durable Objects (SQLite), D1, Wrangler 4, Vitest 4.1, `@cloudflare/vitest-plugin` 1.x (nome atual do antigo `vitest-pool-workers`), `jose` 6.

**Spec:** `docs/superpowers/specs/2026-12-29-acrotime-jogo-design.md`

## Global Constraints

- **Commits:** nenhum `git commit` ou `git push` sem autorização explícita do dono do projeto. Os passos "Commit" só valem depois dela; sem ela, pular o passo e dizer que foi pulado.
- Dependências permitidas: `typescript`, `wrangler`, `vitest`, `@cloudflare/vitest-plugin`, `jose`. Qualquer outra exige aviso prévio.
- `game-core` não importa nada de Cloudflare, não chama `Date.now()`, `Math.random()` nem timers: tempo e acaso vêm em `Ctx`.
- `server` não usa `setTimeout`/`setInterval` nem `ws.accept()` na Sala; só `ctx.acceptWebSocket` e alarmes.
- Tudo que depende de idioma fica no pacote de idioma, como dados.
- Nenhuma frase chega a outro jogador antes da votação; nenhum autor antes do resultado.
- Partida: 7 rodadas, siglas de 4, 4, 5, 5, 6, 7, 8 letras. Escrita: 45, 45, 50, 50, 60, 70, 80 s. Sorteio 3 s, votação 20 s, resultado 7 s, pódio 15 s. Encerramento antecipado: 3 s.
- Sala: até 8 humanos, mínimo de 4 jogadores com robôs. Tolerância de queda: 60 s. Remoção por inatividade: 2 rodadas.
- Identificadores em inglês; tipos de mensagem, códigos de motivo e textos em português.
- Jogo original: não copiar nome, visual ou conteúdo de jogos existentes.

## Review Focus

1. Frase digitada no celular com vírgula sem espaço, espaço duplo, emoji ou acento decomposto ("Comi,macarrão  só 😀 pão") → conferida como uma pessoa leria. (Tarefa 1)
2. Mesma conta abre outra aba e a antiga fecha depois → o jogador continua conectado, sem pausa nem queda. (Tarefa 8)
3. Jogador sozinho cai no meio da votação e volta em 30 s → fase retoma com o tempo que faltava e a frase dele preservada. (Tarefa 6)
4. Mensagem malformada, gigante ou fora de fase → resposta `erro`, sala segue viva. (Tarefa 8)
5. Frase ou apelido com HTML (`<img onerror=…>`) → aparece como texto. (Tarefa 9)

## Escolhas feitas no plano (registradas na seção 8 do desenho)

- O voto pode ser trocado até o fim da votação; vale o último.
- Pessoa nova que entra numa sala pausada retoma a partida em andamento.
- Campeão precisa ter mais de 0 pontos; se ninguém pontuou, o pódio sai sem campeão.
- Quem entra durante o sorteio já escreve naquela rodada.
- A mensagem `pausa` não existe: a sala só pausa quando não há ninguém para recebê-la. `retomada` permanece. Entram `voto_aceito` e `erro`.

## Estrutura de arquivos

```
package.json                     workspaces e scripts test / typecheck / dev
tsconfig.base.json
.gitignore                       node_modules, .wrangler, .dev.vars, .env*
packages/game-core/
  src/types.ts                   tipos de estado, evento, efeito, contexto
  src/protocol.ts                mensagens cliente <-> sala
  src/config.ts                  tempos, tamanhos, limites
  src/text.ts                    normalização, separação em palavras, termos bloqueados
  src/phrase.ts                  conferência da frase
  src/nick.ts                    conferência do apelido
  src/draw.ts                    sorteio de sigla, tema, embaralhamento
  src/bots.ts                    frase, horário e voto dos robôs
  src/score.ts                   pontos da rodada e campeão
  src/match.ts                   step e nextWakeAt
  src/view.ts                    estado interno -> estado público por jogador
  src/lang/types.ts              LanguagePack
  src/lang/pt-br.ts, pt-br-words.ts
  src/lang/index.ts              getPack(code)
  src/index.ts                   reexporta a API pública
  test/*.test.ts, test/helpers.ts
packages/server/
  wrangler.jsonc, vitest.config.ts, migrations/0001_usuarios.sql
  src/index.ts                   rotas do Worker
  src/auth.ts                    Google, sessão, login de desenvolvimento
  src/users.ts                   acesso ao D1
  src/lobby.ts                   Durable Object Lobby (Recepção)
  src/room.ts                    Durable Object Room (Sala)
  public/index.html, public/app.js, public/style.css
  test/*.test.ts, test/helpers.ts, test/setup.ts
```

---

### Task 1: Base do repositório e conferência da frase

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `.gitignore`, `packages/game-core/{package.json,tsconfig.json,vitest.config.ts}`, `src/{config,text,phrase,nick,index}.ts`, `src/lang/{types,index,pt-br}.ts`
- Test: `packages/game-core/test/phrase.test.ts`, `test/nick.test.ts`

**Interfaces — Produces:**

```ts
// lang/types.ts
type WordClass = 's' | 'a' | 'v'                      // substantivo, adjetivo, verbo (3ª pessoa do presente)
interface LanguagePack {
  code: string                                         // 'pt-BR'
  letterWeights: Record<string, number>                // só letras sorteáveis, maiúsculas sem acento
  ignoredWords: string[]
  themes: string[]
  botWords: Record<string, Record<WordClass, string[]>>
  botMolds: Record<number, WordClass[][]>              // por tamanho de sigla, 4 a 8
  botNames: string[]
  blockedTerms: string[]
}
// lang/index.ts
getPack(code: string): LanguagePack | null             // null se o idioma não existe
// text.ts
normalize(s: string): string                           // NFD, sem diacríticos, minúsculas
words(s: string): string[]                             // palavras originais, sem pontuação nas bordas
hasBlockedTerm(s: string, pack: LanguagePack): boolean // compara palavras inteiras normalizadas
// phrase.ts
type PhraseError = 'vazia' | 'longa' | 'bloqueada' | 'nao_comeca_com_letra' | 'ignoradas_demais' | 'iniciais'
checkPhrase(text: string, acronym: string, pack: LanguagePack): { ok: true; text: string } | { ok: false; reason: PhraseError }
// nick.ts
type NickError = 'tamanho' | 'bloqueado'
checkNick(nick: string, pack: LanguagePack): { ok: true; nick: string } | { ok: false; reason: NickError }
```

- [ ] **Step 1: Criar a base.** Workspaces `packages/*`; TypeScript `strict`, `noUncheckedIndexedAccess`, `module` ESNext, `moduleResolution` bundler, `noEmit`. Scripts da raiz: `test` = `npm test --workspaces --if-present`, `typecheck` = `npm run typecheck --workspaces --if-present`. `game-core` exporta `./src/index.ts` direto, sem etapa de build. Instalar `typescript` e `vitest@^4.1.0`.

- [ ] **Step 2: Criar `pt-br.ts`** com `ignoredWords` exatamente: a, o, as, os, um, uma, uns, umas, de, do, da, dos, das, em, no, na, nos, nas, por, pelo, pela, pelos, pelas, para, pra, pro, com, ao, aos, à, às, e, ou, que. Preencher `blockedTerms` com pelo menos 20 insultos e termos discriminatórios comuns em português. Os demais campos ficam vazios até as Tarefas 2 e 3.

- [ ] **Step 3: Escrever os testes que falham**

```ts
const ok = (t: string, s: string) => expect(checkPhrase(t, s, ptBR)).toMatchObject({ ok: true })
const no = (t: string, s: string, reason: PhraseError) => expect(checkPhrase(t, s, ptBR)).toEqual({ ok: false, reason })

test('aceita frase do desenho', () => ok('Comi o Macarrão de Sua Prima', 'CMSP'))
test('acento e cedilha equivalem à letra', () => ok('Água çedo É Ótima', 'ACEO'))
test('hífen conta como uma palavra', () => ok('Guarda-chuva molhado', 'GM'))
test('pontuação nas bordas é ignorada', () => ok('"Comi" (muito)!', 'CM'))
test('palavra ignorada nunca conta, mesmo coincidindo', () => no('O Macaco', 'OM', 'iniciais'))
test('à está na lista de ignoradas', () => ok('Fui à Praia', 'FP'))
test('"é" (verbo) conta; "e" (conjunção) não', () => { ok('Isso é bom', 'IEB'); ok('Pão e bolo', 'PB') })
test('vírgula sem espaço, espaço duplo e emoji', () => ok('Comi,macarrão  só 😀 pão', 'CMSP'))
test('acento decomposto', () => ok('Água Mole'.normalize('NFD'), 'AM'))
test('palavras a mais ou a menos', () => { no('Comi Macarrão', 'CMS', 'iniciais'); no('Comi Macarrão Sempre', 'CM', 'iniciais') })
test('vazia', () => { no('   ', 'CM', 'vazia'); no('😀 !!', 'CM', 'vazia') })
test('limite de 120', () => { ok('C' + 'a'.repeat(117) + ' M', 'CM'); no('C' + 'a'.repeat(118) + ' M', 'CM', 'longa') })
test('número não vale', () => no('Comi 3 Maçãs', 'CM', 'nao_comeca_com_letra'))
test('ignoradas até o tamanho da sigla', () => { ok('Comi o de Maçã', 'CM'); no('Comi o de um Maçã', 'CM', 'ignoradas_demais') })
test('termo bloqueado', () => no(`Comi ${ptBR.blockedTerms[0]}`, 'CX', 'bloqueada'))
// nick.test.ts
test('apelido', () => {
  expect(checkNick('  Ana  ', ptBR)).toEqual({ ok: true, nick: 'Ana' })
  expect(checkNick('ab', ptBR)).toEqual({ ok: false, reason: 'tamanho' })
  expect(checkNick('a'.repeat(17), ptBR)).toEqual({ ok: false, reason: 'tamanho' })
  expect(checkNick(ptBR.blockedTerms[0]!.padEnd(3), ptBR).ok).toBe(false)
  expect(checkNick('Jo\u0000ão\u200B 😀', ptBR)).toEqual({ ok: true, nick: 'João 😀' })
})
```

- [ ] **Step 4: Rodar** `npm test -w packages/game-core`. Esperado: FAIL, funções inexistentes.

- [ ] **Step 5: Implementar.** `words`: remover caracteres de controle e invisíveis (`\p{C}`), separar em `/[\s,;:.!?…/]+/u`, tirar das bordas tudo que não for `\p{L}` ou `\p{N}`, descartar vazias. A comparação com `ignoredWords` usa minúsculas e NFC, **mantendo o acento** (senão "é" viraria "e" e sumiria); só a inicial é comparada sem acento. Ordem das checagens: vazia, longa, bloqueada, nao_comeca_com_letra, ignoradas_demais, iniciais. O comprimento é contado em caracteres Unicode após NFC e trim; o texto devolvido é esse mesmo, com espaços repetidos reduzidos a um.

- [ ] **Step 6: Rodar** `npm test && npm run typecheck`. Esperado: PASS nos dois.

- [ ] **Step 7: Commit** — `feat: base do repositório e conferência de frase`

---

### Task 2: Sorteio de sigla e tema

**Files:**
- Create: `packages/game-core/src/draw.ts`, `test/helpers.ts`, `test/draw.test.ts`
- Modify: `src/lang/pt-br.ts`, `src/index.ts`

**Interfaces:**
- Consumes: `LanguagePack`
- Produces:

```ts
type Rng = () => number                                // [0, 1)
drawAcronym(length: number, pack: LanguagePack, rng: Rng): string
drawTheme(used: string[], pack: LanguagePack, rng: Rng): string
shuffle<T>(items: readonly T[], rng: Rng): T[]         // Fisher–Yates, não altera a entrada
// test/helpers.ts
seeded(seed: number): Rng                              // mulberry32
```

- [ ] **Step 1: Escrever os testes que falham**
  - `sigla respeita tamanho e letras`: 2.000 sorteios com `seeded(1)`, tamanhos 4 a 8: tamanho certo, toda letra em `letterWeights`, nenhuma letra mais de 2 vezes.
  - `K, W e Y nunca saem`: não são chaves de `ptBR.letterWeights`; as outras 23 letras são.
  - `letras raras saem menos`: em 5.000 siglas de 6, cada uma de X, Z, Q, H, U aparece menos que cada uma de C, P, A, M, S.
  - `tema não repete`: 7 sorteios acumulando `used` dão 7 temas distintos.
  - `pacote pt-BR tem temas`: pelo menos 50, sem repetição, nenhum vazio.
  - `shuffle`: mesmos elementos, entrada intacta.

- [ ] **Step 2: Rodar** `npm test -w packages/game-core -- draw`. Esperado: FAIL.

- [ ] **Step 3: Implementar e preencher dados.** Pesos: C 10, P 10, A 9, M 8, S 8, E 7, D 7, T 7, B 6, F 6, R 6, V 5, L 5, G 5, I 5, N 4, O 4, J 3, U 1, H 1, Q 1, Z 1, X 1. Escrever 50 temas curtos e originais, no estilo "Desculpas para chegar atrasado".

- [ ] **Step 4: Rodar** `npm test && npm run typecheck`. Esperado: PASS.

- [ ] **Step 5: Commit** — `feat: sorteio de sigla e tema`

---

### Task 3: Robôs

**Files:**
- Create: `packages/game-core/src/bots.ts`, `src/lang/pt-br-words.ts`, `test/bots.test.ts`
- Modify: `src/lang/pt-br.ts`, `src/index.ts`

**Interfaces:**
- Consumes: `LanguagePack`, `Rng`, `checkPhrase`, `drawAcronym`
- Produces:

```ts
botPhrase(acronym: string, pack: LanguagePack, rng: Rng): string
botActionAt(startsAt: number, durationMs: number, rng: Rng): number  // entre 10% e 90% da fase
botVote(phrases: { id: string; authorId: string }[], botId: string, rng: Rng): string | null  // null se só houver a própria
```

- [ ] **Step 1: Escrever os testes que falham**
  - `banco de palavras`: para cada letra sorteável, soma de `s + a + v` ≥ 30 sem repetição, pelo menos 3 em cada classe, e toda palavra normalizada começa com a letra, não é ignorada nem bloqueada.
  - `moldes`: tamanhos 4 a 8, pelo menos 2 moldes cada, com o comprimento igual ao tamanho.
  - `frase sempre válida`: 1.000 siglas sorteadas de cada tamanho; `checkPhrase(botPhrase(...))` dá `ok: true`.
  - `não repete palavra na mesma frase` quando a sigla tem letra dobrada.
  - `voto nunca na própria frase`: 500 sorteios; e `null` com só a própria.
  - `horário dentro da fase`: entre 10% e 90%.
  - `nomes`: pelo menos 12 nomes de robô distintos, todos aceitos por `checkNick`.

- [ ] **Step 2: Rodar** `npm test -w packages/game-core -- bots`. Esperado: FAIL.

- [ ] **Step 3: Implementar e escrever o banco de palavras.** Verbos na 3ª pessoa do singular do presente ("compra"). Sem concordância de gênero: a frase não precisa fazer sentido. Para H, Q, U, X e Z, completar as 30 principalmente com substantivos. Primeira palavra com maiúscula.

- [ ] **Step 4: Rodar** `npm test && npm run typecheck`. Esperado: PASS.

- [ ] **Step 5: Commit** — `feat: frases e votos dos robôs`

---

### Task 4: Pontuação e campeão

**Files:**
- Create: `packages/game-core/src/score.ts`, `test/score.test.ts`
- Modify: `src/index.ts`

**Interfaces — Produces:**

```ts
interface Phrase { id: string; authorId: string; text: string; at: number }
interface PhraseResult {
  phraseId: string; authorId: string; text: string
  votes: number            // votos recebidos, mesmo se anulados (para exibir)
  annulled: boolean        // autor não votou
  mostVoted: boolean; fastest: boolean; points: number
}
scoreRound(phrases: Phrase[], votes: Record<string, string>): PhraseResult[]   // votes: eleitor -> phraseId
champions(players: { id: string; isBot: boolean; score: number; votesReceived: number; roundsWon: number }[]): string[]
```

- [ ] **Step 1: Escrever os testes que falham**

```ts
const p = (a: string, at: number): Phrase => ({ id: 'f' + a, authorId: a, text: a, at })
const five = [p('A', 30), p('B', 10), p('C', 40), p('D', 5), p('E', 20)]
const pts = (r: PhraseResult[]) => Object.fromEntries(r.map(x => [x.authorId, x.points]))

test('votos, mais votada e rapidez; quem não votou é anulado', () => {
  const r = scoreRound(five, { A: 'fB', B: 'fA', C: 'fA', E: 'fD' })
  expect(pts(r)).toEqual({ A: 40, B: 15, C: 0, D: 0, E: 0 })
  expect(r.find(x => x.authorId === 'D')).toMatchObject({ votes: 1, annulled: true, fastest: false })
})
test('frase anulada não tira o bônus de outra', () => {
  const r = scoreRound(five, { A: 'fD', B: 'fD', C: 'fA', E: 'fD' })
  expect(pts(r)).toEqual({ A: 35, B: 0, C: 0, D: 0, E: 0 })     // 10 + 20 + 5
})
test('empate: todas as mais votadas ganham +20', () => {
  const r = scoreRound([p('A', 1), p('B', 2)], { A: 'fB', B: 'fA' })
  expect(pts(r)).toEqual({ A: 35, B: 30 })
})
test('só frase anulada recebeu voto: ninguém ganha bônus', () =>
  expect(Object.values(pts(scoreRound(five, { A: 'fD', B: 'fD', C: 'fD', E: 'fD' })))).toEqual([0, 0, 0, 0, 0]))
test('ninguém votou: zero para todos', () => expect(Object.values(pts(scoreRound(five, {})))).toEqual([0, 0, 0, 0, 0]))
test('frase única vale 10, sem voto nem bônus', () =>
  expect(scoreRound([p('A', 1)], {})[0]).toMatchObject({ points: 10, votes: 0, annulled: false, mostVoted: false, fastest: false }))
```

  Para `champions`: robô com mais pontos não ganha; empate em pontos decide por `votesReceived`, depois `roundsWon`; persistindo, devolve os dois ids; todos com 0 pontos devolve `[]`.

- [ ] **Step 2: Rodar** `npm test -w packages/game-core -- score`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Voto de quem não enviou frase (entrou no meio) conta normalmente. Voto em frase inexistente ou na própria é ignorado e não livra o autor da anulação.
- [ ] **Step 4: Rodar** `npm test && npm run typecheck`. Esperado: PASS.
- [ ] **Step 5: Commit** — `feat: pontuação e campeão`

---

### Task 5: Máquina de estados — partida completa

**Files:**
- Create: `packages/game-core/src/{types,protocol,match,view}.ts`, `test/match.test.ts`
- Modify: `src/config.ts`, `src/index.ts`, `test/helpers.ts`

**Interfaces:**
- Consumes: tudo das Tarefas 1 a 4
- Produces:

```ts
// types.ts
type PhaseName = 'sorteio' | 'escrita' | 'votacao' | 'resultado' | 'podio'
interface Player {
  id: string; nick: string; isBot: boolean
  disconnectedAt: number | null          // null = conectado; robô é sempre null
  writesFromRound: number                // primeira rodada em que pode escrever
  idleRounds: number
  score: number; votesReceived: number; roundsWon: number
}
interface MatchState {
  round: number                          // 1 a 7
  phase: PhaseName; phaseEndsAt: number
  acronym: string; theme: string; usedThemes: string[]
  players: Player[]
  submissions: Record<string, { text: string; at: number }>
  phrases: Phrase[]                      // embaralhadas; ids 'f1', 'f2'... dados depois de embaralhar
  votes: Record<string, string>
  botPlan: Record<string, number>        // robô -> horário da ação nesta fase
  results: PhraseResult[]; champions: string[]
  paused: { at: number; remainingMs: number } | null
}
type GameEvent =
  | { type: 'join'; playerId: string; nick: string }
  | { type: 'disconnect'; playerId: string }
  | { type: 'submit'; playerId: string; text: string }
  | { type: 'vote'; playerId: string; phraseId: string }
  | { type: 'tick' }
interface Ctx { now: number; rng: Rng; pack: LanguagePack }
type Effect =
  | { type: 'send'; to: 'all' | string; msg: ServerMsg }
  | { type: 'kick'; playerId: string; reason: 'inativo' }
// match.ts
step(state: MatchState | null, event: GameEvent, ctx: Ctx): { state: MatchState | null; effects: Effect[] }
nextWakeAt(state: MatchState | null): number | null    // pausada: paused.at + 60000; senão phaseEndsAt
// view.ts
publicState(state: MatchState, playerId: string): PublicState
```

```ts
// protocol.ts  (contrato para os apps futuros)
type ClientMsg = { tipo: 'enviar_frase'; texto: string } | { tipo: 'votar'; fraseId: string }
interface JogadorPublico { id: string; apelido: string; robo: boolean; conectado: boolean; pontos: number }
interface FraseResultado { id: string; autorId: string; texto: string; votos: number; anulada: boolean; maisVotada: boolean; maisRapida: boolean; pontos: number }
interface PublicState {
  fase: PhaseName; rodada: number; totalRodadas: 7; terminaEm: number
  sigla: string; tema: string; jogadores: JogadorPublico[]
  podeEscrever: boolean; suaFrase: string | null; seuVoto: string | null
  frases: { id: string; texto: string }[]        // só em 'votacao'; vazio nas demais
  suaFraseId: string | null
  resultado: FraseResultado[]                    // só em 'resultado'
  campeoes: string[]                             // só em 'podio'
}
type ServerMsg =
  | { tipo: 'estado'; agora: number; voceId: string; estado: PublicState }
  | { tipo: 'fase'; agora: number; fase: PhaseName; rodada: number; terminaEm: number; sigla: string; tema: string }
  | { tipo: 'frase_aceita'; texto: string }
  | { tipo: 'frase_recusada'; motivo: PhraseError }
  | { tipo: 'voto_aceito'; fraseId: string }
  | { tipo: 'progresso'; feitos: number; total: number }
  | { tipo: 'votacao'; frases: { id: string; texto: string }[]; suaFraseId: string | null }
  | { tipo: 'resultado'; frases: FraseResultado[]; jogadores: JogadorPublico[] }
  | { tipo: 'podio'; campeoes: string[]; jogadores: JogadorPublico[] }
  | { tipo: 'jogadores'; jogadores: JogadorPublico[] }
  | { tipo: 'retomada'; agora: number; terminaEm: number }
  | { tipo: 'erro'; codigo: 'mensagem_invalida' | 'fora_de_fase' | 'nao_pode_escrever' | 'voto_invalido' }
parseClientMsg(raw: unknown): ClientMsg | null   // raw é a string recebida; null se inválida ou com mais de 2.000 caracteres
```

  Helper de teste: `class Sim { state; now; effects; join(id); submit(id, text); vote(id, phraseId); disconnect(id); advance(ms); tick() }`, onde `tick()` leva `now` até `nextWakeAt` e envia o evento, e `validPhrase(acronym)` devolve uma frase válida usando `botPhrase`.

- [ ] **Step 1: Escrever os testes que falham**
  - `primeiro humano inicia partida`: `step(null, join)` → rodada 1, `sorteio`, `phaseEndsAt = now + 3000`, 4 jogadores, 3 robôs, sigla de 4 letras; recebe `estado`.
  - `sequência e durações`: só com ticks, 7 rodadas com siglas 4, 4, 5, 5, 6, 7, 8 e escrita de 45, 45, 50, 50, 60, 70, 80 s; votação 20 s, resultado 7 s, pódio 15 s. O humano envia e vota em cada rodada.
  - `encerramento antecipado`: humano envia aos 10 s → `phaseEndsAt = now + 3000`; após o tick, votação com 4 frases (robôs pendentes enviaram).
  - `não prorroga`: enviar faltando 1 s mantém o término original.
  - `reenvio`: vale a última frase, `at` atualizado, `progresso.feitos` não aumenta.
  - `recusa`: frase inválida → `frase_recusada` com motivo só para o autor, envio anterior preservado.
  - `sigilo`: na escrita, nenhum efeito para outro jogador contém o texto; em `votacao`, nem `votacao` nem `publicState` contêm `authorId` ou marca de robô.
  - `voto`: na própria ou em id inexistente → `erro voto_invalido`; segundo voto substitui o primeiro.
  - `fora de fase`: votar na escrita ou enviar na votação → `erro fora_de_fase`, estado igual.
  - `nenhuma frase` e `frase única` (estado montado com 4 humanos, sem robôs): pula votação e vai a `resultado`; ninguém pontua no primeiro caso, 10 pontos no segundo.
  - `robô atrasado`: ação de robô com horário vencido é aplicada no próximo evento e aparece em `progresso`.
  - `pódio e nova partida`: campeão é o humano; depois de 15 s, rodada 1 com pontos, votos e vitórias zerados e os mesmos humanos.
  - `acumulado entre rodadas`: em 2 rodadas montadas à mão, `votesReceived` não soma votos anulados, `roundsWon` sobe só para quem levou o +20 e `score` é a soma dos pontos das rodadas.
  - `serializável`: `JSON.parse(JSON.stringify(state))` a cada passo não muda o desfecho (mesma semente).

- [ ] **Step 2: Rodar** `npm test -w packages/game-core -- match`. Esperado: FAIL.

- [ ] **Step 3: Implementar.** `step` não altera o estado recebido (`structuredClone` na entrada). Ordem em todo evento: aplicar ações de robô vencidas, tratar o evento, verificar encerramento antecipado. `tick` antes de `nextWakeAt` não muda fase. Encerramento antecipado considera os humanos conectados que podem agir na fase, e só se houver ao menos um. `votacao` é enviada individualmente, por causa de `suaFraseId`.

- [ ] **Step 4: Rodar** `npm test && npm run typecheck`. Esperado: PASS.

- [ ] **Step 5: Commit** — `feat: máquina de estados da partida`

---

### Task 6: Máquina de estados — presença

**Files:**
- Modify: `packages/game-core/src/match.ts`
- Create: `packages/game-core/test/presence.test.ts`

**Interfaces:** Consumes `step`, `nextWakeAt`, `Sim`. Produces: comportamento completo de `join` e `disconnect`; e `humanIds(state: MatchState | null): string[]` (inclui quem está nos 60 s de tolerância), usado pela Sala.

- [ ] **Step 1: Escrever os testes que falham**
  - `entrar no sorteio`: escreve já nesta rodada. `entrar na escrita`: `podeEscrever` falso, enviar dá `nao_pode_escrever`, vota nesta rodada e escreve na próxima.
  - `quem só observa a escrita não segura nem dispara o encerramento antecipado`.
  - `robôs trocam entre rodadas`: 2º humano no meio da rodada 1 → continuam 3 robôs; na rodada 2, 2 robôs. Com 4 humanos, nenhum. Se um humano sai de vez, volta 1 robô na rodada seguinte, com 0 ponto.
  - `queda com outro humano presente`: partida segue; volta aos 59 s com os pontos; após 60 s, o próximo evento o remove e `jogadores` é enviado.
  - `quem caiu não segura o encerramento antecipado`.
  - `último humano cai`: `paused.remainingMs` é o que faltava; `nextWakeAt = paused.at + 60000`; nenhum robô age durante a pausa.
  - `volta em 30 s na votação`: mesma fase, `phaseEndsAt = now + remainingMs`, frase e voto preservados, horários de `botPlan` deslocados pelo tempo pausado; recebe `estado` e `retomada`.
  - `não volta`: tick aos 60 s → `state = null`, `nextWakeAt = null`.
  - `join repetido de quem está conectado`: não duplica jogador, reenvia `estado`.
  - `inativo`: 2 rodadas seguidas sem enviar nem votar → `kick` ao fim da segunda; agir em uma delas zera a conta; rodada em que não podia escrever não conta. Se era o último humano, `state = null`.

- [ ] **Step 2: Rodar** `npm test -w packages/game-core -- presence`. Esperado: FAIL.
- [ ] **Step 3: Implementar** em `match.ts`. Expirar os desconectados há 60 s ou mais no começo de todo evento, exceto quando o evento é o `join` do próprio jogador dentro do prazo.
- [ ] **Step 4: Rodar** `npm test && npm run typecheck`. Esperado: PASS, inclusive a Tarefa 5.
- [ ] **Step 5: Commit** — `feat: entrada, queda, pausa e inatividade`

---

### Task 7: Servidor — login e apelido

**Files:**
- Create: `packages/server/{package.json,tsconfig.json,wrangler.jsonc,vitest.config.ts}`, `migrations/0001_usuarios.sql`, `src/{index,auth,users}.ts`, `test/{setup,helpers,auth.test}.ts`

**Interfaces:**
- Consumes: `checkNick`, `ptBR`
- Produces:

```ts
interface User { id: string; nick: string | null }
// auth.ts
verifyGoogleToken(token: string, clientId: string, getKey: JWTVerifyGetKey): Promise<string | null>  // devolve o sub
createSession(userId: string, secret: string): Promise<string>        // JWT HS256, 30 dias
readSession(req: Request, secret: string): Promise<string | null>     // cookie 'sessao' ou Authorization: Bearer
// users.ts
findOrCreateUser(db: D1Database, googleSub: string, now: number): Promise<User>
getUser(db: D1Database, id: string): Promise<User | null>
setNick(db: D1Database, id: string, nick: string): Promise<void>
// test/helpers.ts
login(name: string): Promise<{ cookie: string; userId: string }>       // /auth/dev + apelido
```

| Rota | Resposta |
|---|---|
| `GET /api/config` | `{ googleClientId, loginDev }` |
| `POST /auth/google` `{ credential }` | 200 `{ id, apelido }` + cookie; 401 se inválido |
| `POST /auth/dev` `{ nome }` | igual, com `google_sub = 'dev:' + nome`; **404 se `DEV_LOGIN !== '1'`** |
| `POST /auth/sair` | 204 e apaga o cookie |
| `GET /api/eu` | `{ id, apelido }` ou 401 |
| `PUT /api/apelido` `{ apelido }` | 200; 400 `{ motivo }`; 401 |

- [ ] **Step 1: Criar a configuração.** `wrangler.jsonc`: `name: "acrotime"`, `main: "src/index.ts"`, `compatibility_date: "2026-12-22"`, D1 `DB` com `migrations_dir: "migrations"` e `database_id: "local"`, `assets: { directory: "./public", binding: "ASSETS" }` (criar a pasta com um `index.html` provisório). Tabela `usuarios(id TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, apelido TEXT, criado_em INTEGER NOT NULL)`. Vitest com `cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" }, miniflare: { bindings: { DEV_LOGIN: "1", SESSION_SECRET: "segredo-de-teste-com-32-caracteres!!", GOOGLE_CLIENT_ID: "cliente-teste", TEST_MIGRATIONS } } })`, usando `readD1Migrations` na config e `applyD1Migrations` em `test/setup.ts`. Script `dev`: `wrangler d1 migrations apply DB --local && wrangler dev --var DEV_LOGIN:1 --var SESSION_SECRET:somente-desenvolvimento-local-32c`. Nada de `.dev.vars`. Instalar `wrangler`, `@cloudflare/vitest-plugin`, `jose`. Tipos de `Env` por `wrangler types`, com as variáveis e segredos declarados à mão.

- [ ] **Step 2: Escrever os testes que falham**
  - `token Google válido`: chaves RS256 geradas no teste com `createLocalJWKSet`; devolve o `sub`. Emissores aceitos: `https://accounts.google.com` e `accounts.google.com`.
  - `token recusado` → `null`: audiência errada, emissor errado, expirado, assinado por outra chave, texto qualquer.
  - `/auth/google` com token inválido responde 401, sem cookie.
  - `/auth/dev`: cria usuário; mesmo nome devolve o mesmo id; com `DEV_LOGIN` ausente (chamar o handler com `env` sem a variável) responde 404.
  - `sessão`: adulterada, expirada ou assinada com outro segredo → 401 em `/api/eu`; funciona por cookie e por Bearer.
  - `cookie`: `HttpOnly`, `SameSite=Lax`, `Path=/`, e `Secure` quando a URL é https.
  - `apelido`: `ab` → 400 `tamanho`; `Ana` → 200 e aparece em `/api/eu`; sem sessão → 401.
  - `corpo que não é JSON` → 400, não 500.

- [ ] **Step 3: Rodar** `npm test -w packages/server`. Esperado: FAIL.
- [ ] **Step 4: Implementar.** Em produção, `getKey` é `createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))`. Se `SESSION_SECRET` faltar ou tiver menos de 32 caracteres, as rotas de login respondem 500 e registram o motivo, sem emitir sessão. Nunca registrar tokens.
- [ ] **Step 5: Rodar** `npm test && npm run typecheck`. Esperado: PASS.
- [ ] **Step 6: Commit** — `feat: login com Google, sessão e apelido`

---

### Task 8: Servidor — Recepção e Sala

**Files:**
- Create: `packages/server/src/{lobby,room}.ts`, `test/{lobby,room}.test.ts`
- Modify: `src/index.ts`, `wrangler.jsonc`, `test/helpers.ts`

**Interfaces:**
- Consumes: `step`, `nextWakeAt`, `humanIds`, `parseClientMsg`, `readSession`, `getUser`
- Produces:

```ts
class Lobby extends DurableObject<Env> {                        // uma instância por idioma: idFromName('pt-BR')
  assign(userId: string): Promise<string>                       // nome da sala, 'pt-BR:<uuid>'
  report(room: string, userIds: string[]): Promise<void>        // lista completa; vazia remove a sala
}
class Room extends DurableObject<Env> {
  fetch(req: Request): Promise<Response>                        // upgrade; cabeçalhos internos x-sala, x-usuario, x-apelido (com encodeURIComponent)
}
// GET /ws -> 101 | 401 sem sessão | 403 sem apelido ou Origin diferente do host | 426 sem Upgrade | 503 sem vaga após 3 tentativas
// Códigos de fechamento: 4001 substituída por outra conexão, 4002 inativo
// test/helpers.ts
connect(cookie: string): Promise<TestSocket>                    // next(tipo): espera a próxima mensagem do tipo; send(msg); close(); closed
```

- [ ] **Step 1: Configurar** bindings `LOBBY` e `ROOM` e a migração `{ "tag": "v1", "new_sqlite_classes": ["Lobby", "Room"] }`.

- [ ] **Step 2: Escrever os testes que falham.** Usar `runDurableObjectAlarm` para avançar fases, `evictDurableObject` para simular o sono e `runInDurableObject` para inspecionar.
  - Recepção: `quem já tem sala volta para ela`; `escolhe a sala com mais humanos e vaga`; `sala com 8 não recebe`; `sem vaga cria outra`; `report vazio remove a sala`; `estado sobrevive a evictDurableObject`.
  - `partida completa`: 2 clientes jogam as 7 rodadas por WebSocket, enviando e votando; ambos recebem `podio` com o mesmo campeão; a sala segue para nova partida.
  - `dorme e acorda`: `evictDurableObject` no meio da escrita, depois enviar frase → `frase_aceita`, mesma sigla.
  - `segunda aba`: a primeira fecha com 4001; depois disso o jogador continua conectado e `paused` é `null`.
  - `queda do único jogador`: fechar → `paused` preenchido e alarme em até 60 s; reconectar → `estado` e `retomada`, na mesma sala.
  - `sala esvazia`: queda + alarme → armazenamento vazio, nenhum alarme agendado, Recepção sem a sala.
  - `lixo não derruba`: enviar `'{'`, `'[]'`, binário, 5.000 caracteres e voto fora de fase → `erro` para cada um; em seguida uma jogada válida funciona.
  - `inativo`: fecha com 4002 após 2 rodadas paradas.
  - `lotada`: 9º humano vai para outra sala.
  - `apelido fora do ASCII`: `João 😀` chega idêntico na mensagem `jogadores`.
  - `gravação econômica`: enviar uma frase sem mudar o fim da fase não chama `setAlarm`.
  - `porta`: respostas 401, 403 (sem apelido), 403 (Origin de outro site), 426. Cabeçalhos `x-usuario` enviados pelo cliente são descartados pelo Worker.

- [ ] **Step 3: Rodar** `npm test -w packages/server -- lobby room`. Esperado: FAIL.

- [ ] **Step 4: Implementar a Sala.** Um método central `apply(event, now)`: chama `step`, grava o estado (ou `deleteAll` se `null`), agenda ou remove o alarme conforme `nextWakeAt`, envia os efeitos e avisa a Recepção só quando `humanIds` mudou. Decisões que os testes sozinhos não mostram:
  - Estado carregado no construtor com `blockConcurrencyWhile`; nome da sala gravado junto.
  - `acceptWebSocket(server, [userId])`; a etiqueta identifica o jogador depois do sono.
  - `alarm()` usa `now = max(Date.now(), nextWakeAt(state))`, para o alarme sempre avançar a fase que o agendou.
  - `webSocketClose` e `webSocketError` só geram `disconnect` se não houver outro socket aberto com a mesma etiqueta.
  - Sala com 8 humanos responde 409 a quem não está nela e reenvia `report`; o Worker pede outra sala, até 3 vezes.
  - O estado é gravado num único valor, e `setAlarm` só é chamado quando `nextWakeAt` mudou: linhas escritas são o limite que aperta primeiro no plano gratuito.
  - O pacote de idioma vem de `getPack` com o prefixo do nome da sala (`pt-BR:`). O Worker usa `pt-BR` numa única constante.
  - Falha ao enviar para um socket não interrompe os demais. `rng` é `Math.random`.

- [ ] **Step 5: Implementar a Recepção.** `assign` reserva o lugar na hora, para duas entradas simultâneas caírem na mesma sala; `report` substitui a lista daquela sala.

- [ ] **Step 6: Rodar** `npm test && npm run typecheck`. Esperado: PASS.
- [ ] **Step 7: Commit** — `feat: salas em tempo real`

---

### Task 9: Cliente mínimo e partida real no navegador

**Files:**
- Create: `packages/server/public/{app.js,style.css}`, `packages/server/test/client.test.ts`, `README.md`
- Modify: `packages/server/public/index.html`, `package.json` (script `dev`)

**Interfaces:** Consumes as rotas da Tarefa 7 e o protocolo da Tarefa 5.

- [ ] **Step 1: Escrever o teste que falha.** `cliente nunca interpreta HTML`: importar `../public/app.js?raw` e afirmar que não contém `innerHTML`, `outerHTML`, `insertAdjacentHTML` nem `document.write`. `página é servida`: `env.ASSETS.fetch('https://x/')` responde 200 com `app.js` no corpo (`exports.default.fetch` não expõe arquivos estáticos).

- [ ] **Step 2: Rodar** `npm test -w packages/server -- client`. Esperado: FAIL.

- [ ] **Step 3: Implementar**, em JavaScript puro, sem etapa de build e sem capricho visual:
  - Entrar: botão do Google (Google Identity Services) se houver `googleClientId`; campo de nome se `loginDev`. Depois, apelido se faltar.
  - Jogo: sigla, tema, rodada, contagem regressiva, campo de frase com o motivo da recusa em português, lista de votação com a própria frase desabilitada, resultado com autores e marca "robô", placar e pódio.
  - Relógio: diferença entre `agora` da mensagem e o relógio local, para a contagem não depender da hora do aparelho.
  - Reconexão com espera de 1, 2, 4, 8 s (teto 8). Não reconectar em 4001 ("aberto em outra aba") nem 4002 ("saiu por inatividade"), mostrando um botão para voltar.
  - Legível em tela de celular de 360 px.

- [ ] **Step 4: Rodar** `npm test && npm run typecheck`. Esperado: PASS.

- [ ] **Step 5: Jogar de verdade.** `npm run dev` e, em dois perfis de navegador, jogar uma partida inteira. Conferir e relatar cada item: sozinho com 3 robôs; segundo jogador entra no meio; recarregar a página na votação retoma; frase `<b>oi</b>` aparece como texto; pódio e nova partida automática. O que não puder ser verificado deve ser dito.

- [ ] **Step 6: Escrever o README**: o que é, como instalar, rodar e testar, e onde ficam as regras e o pacote de idioma.

- [ ] **Step 7: Commit** — `feat: cliente web mínimo`

---

### Task 10: Publicação — só com pedido explícito

**Não iniciar** sem o dono do projeto pedir a publicação e fornecer a conta Cloudflare e o ID de cliente OAuth.

- [ ] **Step 1:** Criar o D1 (`wrangler d1 create acrotime`), colocar o `database_id` real em `wrangler.jsonc`, aplicar as migrações com `--remote`.
- [ ] **Step 2:** `GOOGLE_CLIENT_ID` como variável; `SESSION_SECRET` com `wrangler secret put`, digitado pelo dono. Confirmar que `DEV_LOGIN` não existe em produção.
- [ ] **Step 3:** `wrangler deploy`; o dono cadastra a origem publicada no Google Cloud Console.
- [ ] **Step 4:** Verificar: `POST /auth/dev` responde 404; login real com Google funciona; uma partida completa com duas contas; uso de requisições e duração no painel.
