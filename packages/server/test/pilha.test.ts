import { expect, test } from 'vitest'
import { criarPilha } from '../public/pilha.js'

/** Histórico como o do navegador: `go` só termina depois, quando `assentar` é chamado. */
function navegador(inicial: any[] = [null]) {
  const entradas = [...inicial]
  let i = entradas.length - 1
  let pendente = 0
  let avisar = (_: any) => {}
  const historico = {
    get state() { return entradas[i] },
    pushState(state: any) { entradas.splice(++i, Infinity, state) },
    go(n: number) { pendente += n },
  }
  const assentar = () => {
    while (pendente) {
      i += pendente
      pendente = 0
      avisar({ state: entradas[i] })
    }
  }
  return {
    pilha: criarPilha(historico as any, ((_: string, f: any) => { avisar = f }) as any),
    voltar() { i--; avisar({ state: entradas[i] }); assentar() },
    assentar,
    posicao: () => i,
  }
}

test('voltar fecha uma camada por vez, da mais nova para a mais antiga', () => {
  const n = navegador()
  const fechou: string[] = []
  n.pilha.abrir(() => fechou.push('partida'))
  n.pilha.abrir(() => fechou.push('conversa'))
  n.voltar()
  expect(fechou).toEqual(['conversa'])
  n.voltar()
  expect(fechou).toEqual(['conversa', 'partida'])
  expect(n.posicao()).toBe(0)
})

test('camada fechada pela tela sai do histórico sem avisar de novo', () => {
  const n = navegador()
  const fechou: string[] = []
  const partida = n.pilha.abrir(() => fechou.push('partida'))
  n.pilha.abrir(() => fechou.push('conversa'))
  n.pilha.retirar(partida)
  n.pilha.retirar(partida)
  n.assentar()
  expect(fechou).toEqual([])
  expect(n.posicao()).toBe(0)
})

test('abrir outra camada antes de o navegador terminar de voltar não perde nenhuma', () => {
  const n = navegador()
  const fechou: string[] = []
  n.pilha.retirar(n.pilha.abrir(() => fechou.push('conta')))
  n.pilha.abrir(() => fechou.push('partida'))
  n.assentar()
  expect(n.posicao()).toBe(1)
  n.voltar()
  expect(fechou).toEqual(['partida'])
  expect(n.posicao()).toBe(0)
})

test('depois de recarregar, as entradas antigas são descartadas', () => {
  const n = navegador([null, { camada: 1 }, { camada: 2 }])
  n.assentar()
  expect(n.posicao()).toBe(0)
})
