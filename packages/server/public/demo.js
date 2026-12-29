// Amostra do jogo nas páginas do site: as letras acendem enquanto a pessoa escreve. Nada é enviado.

import { lerFrase } from './sigla.js'

for (const amostra of document.querySelectorAll('.amostra')) {
  const campo = amostra.querySelector('input')
  const dica = amostra.querySelector('[role=status]')
  const inicio = dica.textContent
  const ler = () => {
    const { pecas, pronta, falta } = lerFrase(campo.value, amostra.dataset.sigla)
    amostra.querySelectorAll('.letra').forEach((el, i) => { el.dataset.estado = pecas[i].estado })
    dica.textContent = campo.value.trim() === '' ? inicio : pronta ? 'Fechou a sigla! Agora jogue contra outras pessoas.' : falta
  }
  campo.addEventListener('input', ler)
  // Ao voltar para a página, o navegador pode devolver o que estava escrito.
  if (campo.value) ler()
}
