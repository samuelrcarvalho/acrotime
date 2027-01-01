// No aplicativo, as páginas do site abrem dentro do jogo, sem o menu e o rodapé do site. Roda antes de a página aparecer.
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) {
  const path = location.pathname
  const sala = /^\/salas\/([^/]+)$/.exec(path)
  location.replace(sala ? `/jogar?sala=${sala[1]}` : path === '/' ? '/jogar' : `/jogar#${path}`)
}
