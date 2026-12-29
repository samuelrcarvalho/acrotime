// Aviso sonoro do começo da rodada. O navegador só libera som depois que a pessoa mexe na página.

let ligado = true
try {
  ligado = localStorage.getItem('som') !== 'nao'
} catch {}

let audio = null
const acordar = () => {
  if (!ligado || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state !== 'running') audio.resume().catch(() => {})
}
for (const gesto of ['pointerup', 'click', 'keydown']) addEventListener(gesto, acordar, { passive: true })

export const somLigado = () => ligado

export function mudarSom() {
  ligado = !ligado
  try {
    localStorage.setItem('som', ligado ? 'sim' : 'nao')
  } catch {}
  // Ligar já mostra como é o som.
  if (ligado) {
    acordar()
    tocar()
  }
}

/** Três notas subindo, em meio segundo. */
export function tocar() {
  if (!ligado || audio === null) return
  ;[523, 659, 880].forEach((frequencia, i) => {
    const quando = audio.currentTime + 0.03 + i * 0.14
    const nota = audio.createOscillator()
    const volume = audio.createGain()
    nota.type = 'triangle'
    nota.frequency.value = frequencia
    volume.gain.setValueAtTime(0, quando)
    volume.gain.linearRampToValueAtTime(0.25, quando + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.001, quando + 0.24)
    nota.connect(volume).connect(audio.destination)
    nota.start(quando)
    nota.stop(quando + 0.26)
  })
}
