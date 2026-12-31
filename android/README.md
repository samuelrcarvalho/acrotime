# Acrotime para Android

O app abre o site `acrotime.tomzin.com.br` em tela cheia (Trusted Web Activity). O que é publicado no site aparece no
app na hora; só mudança de nome, ícone, cor, atalho ou versão do Android pede um app novo.

- **Fonte:** `twa-manifest.json`. O resto da pasta é gerado; não edite à mão.
- **Refazer o projeto** depois de mudar a fonte: `npx @bubblewrap/cli@1.28.1 update` (sobe a versão sozinho).
- **Compilar e assinar:** `./gerar.sh`. Precisa do Java 17 (`brew install openjdk@17`) e do Android SDK 36.
- **Chave:** `~/.acrotime-android` (`envio.jks` e `senha.txt`), fora do repositório. É a chave de envio; a chave final é
  guardada pela Play.
- **Vínculo com o site:** `packages/server/public/.well-known/assetlinks.json` lista as impressões digitais aceitas.
  Sem a da Play ("Assinatura de apps" no Play Console), o app instalado pela loja abre com a barra do navegador.
