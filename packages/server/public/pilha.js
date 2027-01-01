// O botão voltar do aparelho fecha o que está por cima, uma coisa por vez: conversa, partida, aba, página de leitura.
// Cada camada aberta tem uma entrada no histórico do navegador.

export function criarPilha(historico = history, ouvir = addEventListener) {
  const camadas = []
  /** Quantas entradas nossas existem no histórico. Depois de recarregar, as antigas continuam lá. */
  let marcas = historico.state?.camada ?? 0
  /** Nós pedimos para voltar e o navegador ainda não respondeu. */
  let voltando = false

  function acertar() {
    if (voltando) return
    while (marcas < camadas.length) {
      marcas++
      historico.pushState({ camada: marcas }, '', camadas[marcas - 1].url)
    }
    if (marcas > camadas.length) {
      voltando = true
      historico.go(camadas.length - marcas)
    }
  }

  ouvir('popstate', (e) => {
    marcas = e.state?.camada ?? 0
    if (voltando) voltando = false
    else while (camadas.length > marcas) camadas.pop().aoVoltar()
    acertar()
  })
  acertar()

  return {
    /** Abre uma camada. `aoVoltar` roda quando a pessoa usa o botão voltar. */
    abrir(aoVoltar, url) {
      const camada = { aoVoltar, url }
      camadas.push(camada)
      acertar()
      return camada
    },
    /** A tela já fechou a camada por conta própria. Leva junto o que estava por cima. */
    retirar(camada) {
      const i = camadas.indexOf(camada)
      if (i === -1) return
      camadas.length = i
      acertar()
    },
  }
}
