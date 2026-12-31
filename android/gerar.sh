#!/usr/bin/env bash
# Compila e assina o app. Deixa em android/saida o .aab (vai para a Play) e o .apk (para testar no aparelho).
set -euo pipefail
cd "$(dirname "$0")"

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
# A chave e a senha ficam fora do repositório, que é público.
CHAVES="${ACROTIME_CHAVES:-$HOME/.acrotime-android}"
FERRAMENTAS="$ANDROID_HOME/build-tools/36.0.0"

./gradlew --console=plain bundleRelease assembleRelease

mkdir -p saida
"$FERRAMENTAS/zipalign" -f -p 4 app/build/outputs/apk/release/app-release-unsigned.apk saida/acrotime.apk
"$FERRAMENTAS/apksigner" sign --ks "$CHAVES/envio.jks" --ks-key-alias envio --ks-pass "file:$CHAVES/senha.txt" saida/acrotime.apk
"$JAVA_HOME/bin/jarsigner" -keystore "$CHAVES/envio.jks" -storepass:file "$CHAVES/senha.txt" \
  -signedjar saida/acrotime.aab app/build/outputs/bundle/release/app-release.aab envio > /dev/null
ls -l saida
