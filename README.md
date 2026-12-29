# AcroTime

Jogo de siglas em tempo real. A cada rodada saem uma sigla e um tema; cada pessoa escreve
uma frase cujas palavras começam com as letras da sigla, todos votam, e depois de 7 rodadas
sai o campeão. Robôs completam a sala quando falta gente.

## Rodar na sua máquina

Precisa de Node 22.19 ou mais novo.

```sh
npm install
npm run dev
```

Abra http://localhost:8787. O login de desenvolvimento pede só um nome; para jogar com duas
pessoas, use dois perfis de navegador (ou uma janela anônima) com nomes diferentes.

## Testar

```sh
npm test
npm run typecheck
```

## Onde fica cada coisa

- `packages/game-core`: as regras, sem nada de Cloudflare. `src/match.ts` é a partida;
  `src/protocol.ts` é o contrato de mensagens com os clientes.
- `packages/game-core/src/lang`: tudo que depende de idioma (letras, palavrinhas ignoradas,
  temas, palavras dos robôs, termos bloqueados). Um idioma novo é um novo pacote aqui.
- `packages/server`: Worker (`index.ts`), Recepção (`lobby.ts`), Sala (`room.ts`), login e a
  tela mínima em `public/`.

`DEV_LOGIN` só pode existir na sua máquina. Em produção o login é com Google e exige
`GOOGLE_CLIENT_ID` e o segredo `SESSION_SECRET` (32 caracteres ou mais).

Desenho e plano: `docs/superpowers/`.
