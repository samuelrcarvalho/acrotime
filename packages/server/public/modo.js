// Aberto como aplicativo (Android ou instalado na tela inicial), o jogo troca os modos de site por modos de app.

export const noApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
if (noApp) document.documentElement.classList.add('no-app')
