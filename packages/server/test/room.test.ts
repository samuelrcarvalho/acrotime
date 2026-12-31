import { applyD1Migrations, evictDurableObject, reset, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { checkPhrase, getPack, type LanguagePack, type MatchState } from '@acrotime/game-core'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { call, connect, login, openSocket, ORIGIN, type TestSocket } from './helpers'

const pack: LanguagePack = getPack('pt-BR')!

beforeEach(async () => {
  await reset()
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})

const lobby = () => env.LOBBY.get(env.LOBBY.idFromName('pt-BR'))
const roomOf = async (userId: string) => env.ROOM.get(env.ROOM.idFromName(await lobby().assign(userId)))
type RoomStub = Awaited<ReturnType<typeof roomOf>>
const stateOf = (room: RoomStub) =>
  runInDurableObject(room, async (_, ctx) => (await ctx.storage.get<{ state: MatchState }>('sala'))?.state ?? null)

const humansOf = (s: MatchState | null) => s?.players.filter((p) => !p.isBot).map((p) => p.id)

/** Frase válida para a sigla, com palavras do banco dos robôs. */
const phraseFor = (acronym: string) => {
  const text = [...acronym].map((l) => pack.botWords[l]!.s[0]).join(' ')
  expect(checkPhrase(text, acronym, pack).ok).toBe(true)
  return text
}

/** Sigla da rodada em andamento: a partida já abre na escrita. */
const siglaDe = async (room: RoomStub) => (await stateOf(room))!.acronym

async function enter(name: string, nick = name) {
  const { cookie, userId } = await login(name, nick)
  const socket = await connect(cookie)
  const hello = await socket.next('estado')
  return { cookie, userId, socket, hello, room: await roomOf(userId) }
}

/** Avança até a próxima vez da fase pedida e devolve a mensagem dela. */
async function until(room: RoomStub, socket: TestSocket, fase: string) {
  for (let i = 0; i < 6; i++) {
    expect(await runDurableObjectAlarm(room)).toBe(true)
    const msg = await socket.next('fase')
    if (msg.fase === fase) return msg
  }
  throw new Error(`nunca chegou em ${fase}`)
}

function fakeSocket(ctx: DurableObjectState) {
  const { 1: server } = new WebSocketPair()
  ctx.acceptWebSocket(server, ['ana'])
  return server
}

test('duas pessoas jogam a partida inteira e a sala segue para outra', async () => {
  const a = await enter('ana')
  const b = await enter('bia')
  expect(b.hello.estado.jogadores.filter((j) => !j.robo).map((j) => j.apelido)).toEqual(['ana', 'bia'])
  for (let round = 1; round <= 6; round++) {
    const sigla = await siglaDe(a.room)
    for (const fase of ['escrita', 'votacao', 'resultado']) {
      if (fase !== 'escrita') await runDurableObjectAlarm(a.room)
      for (const p of [a, b]) {
        // A escrita da 1ª rodada começou antes de eles entrarem.
        if (fase !== 'escrita' || round > 1) {
          let msg = await p.socket.next('fase')
          while (msg.fase !== fase) msg = await p.socket.next('fase')
          expect(msg.rodada).toBe(round)
        }
        if (fase === 'escrita') {
          p.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
          await p.socket.next('frase_aceita')
        }
        if (fase === 'votacao') {
          const { frases, suaFraseId } = await p.socket.next('votacao')
          expect(suaFraseId).not.toBeNull()
          p.socket.send({ tipo: 'votar', fraseId: frases.find((f) => f.id !== suaFraseId)!.id })
          await p.socket.next('voto_aceito')
        }
        // Na 1ª rodada ainda são 3 robôs: eles só saem entre rodadas.
        if (fase === 'resultado') expect((await p.socket.next('resultado')).frases).toHaveLength(round === 1 ? 5 : 4)
      }
    }
    await runDurableObjectAlarm(a.room)
  }
  const [pa, pb] = [await a.socket.next('podio'), await b.socket.next('podio')]
  expect(pa.campeoes.length).toBeGreaterThan(0)
  expect(pa).toEqual(pb)
  await runDurableObjectAlarm(a.room)
  expect(await a.socket.next('fase')).toMatchObject({ fase: 'escrita', rodada: 1 })
})

test('dorme no meio da escrita e acorda sabendo de tudo', async () => {
  const a = await enter('ana')
  const sigla = await siglaDe(a.room)
  await evictDurableObject(a.room)
  a.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
  await a.socket.next('frase_aceita')
  expect((await stateOf(a.room))!.acronym).toBe(sigla)
})

test('segunda aba substitui a primeira sem derrubar o jogador', async () => {
  const a = await enter('ana')
  const second = await connect(a.cookie)
  expect(await a.socket.closed).toBe(4001)
  await second.next('estado')
  a.socket.close()
  // Uma volta completa garante que o fechamento da primeira já foi processado.
  second.raw('x')
  await second.next('erro')
  const state = await stateOf(a.room)
  expect(state!.paused).toBeNull()
  expect(state!.players.find((p) => p.id === a.userId)!.disconnectedAt).toBeNull()
})

describe('queda do único jogador', () => {
  const dropped = async () => {
    const a = await enter('ana')
    a.socket.close()
    await vi.waitFor(async () => expect((await stateOf(a.room))!.paused).not.toBeNull())
    return a
  }

  test('pausa, e a volta retoma na mesma sala', async () => {
    const a = await dropped()
    const alarm = await runInDurableObject(a.room, (_, ctx) => ctx.storage.getAlarm())
    expect(alarm! - Date.now()).toBeGreaterThan(50_000)
    expect(alarm! - Date.now()).toBeLessThanOrEqual(60_000)
    const back = await connect(a.cookie)
    await back.next('retomada')
    expect(await back.next('estado')).toMatchObject({ estado: { fase: 'escrita', rodada: 1 } })
    expect((await stateOf(a.room))!.paused).toBeNull()
  })

  test('sem volta, a sala some por completo', async () => {
    const a = await dropped()
    await runDurableObjectAlarm(a.room)
    await runInDurableObject(a.room, async (_, ctx) => {
      expect((await ctx.storage.list()).size).toBe(0)
      expect(await ctx.storage.getAlarm()).toBeNull()
    })
    const next = await roomOf('outra-pessoa')
    expect(next.id.equals(a.room.id)).toBe(false)
  })
})

test('mensagens inválidas dão erro e a sala continua viva', async () => {
  const a = await enter('ana')
  const sigla = await siglaDe(a.room)
  for (const bad of ['{', '[]', new ArrayBuffer(8), 'x'.repeat(5000)]) {
    a.socket.raw(bad)
    expect((await a.socket.next('erro')).codigo).toBe('mensagem_invalida')
  }
  a.socket.send({ tipo: 'votar', fraseId: 'f1' })
  expect((await a.socket.next('erro')).codigo).toBe('fora_de_fase')
  a.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
  await a.socket.next('frase_aceita')
})

test('quem fica parado 2 rodadas é desconectado com 4002', async () => {
  const a = await enter('ana')
  for (let i = 0; i < 10 && (await stateOf(a.room)); i++) await runDurableObjectAlarm(a.room)
  expect(await a.socket.closed).toBe(4002)
  expect(await stateOf(a.room)).toBeNull()
})

test('fechamento que chega depois de a sala esvaziar e dormir não causa erro', async () => {
  const a = await enter('ana')
  await runInDurableObject(a.room, (_, ctx) => ctx.storage.deleteAll())
  await evictDurableObject(a.room)
  await runInDurableObject(a.room, async (room, ctx) => {
    await room.webSocketClose(fakeSocket(ctx))
    expect((await ctx.storage.list()).size).toBe(0)
  })
})

test('a nona pessoa vai para outra sala', async () => {
  const eight = []
  for (let i = 0; i < 8; i++) eight.push(await enter(`pessoa${i}`))
  const first = eight[0]!.room.id
  expect(eight.every((p) => p.room.id.equals(first))).toBe(true)
  expect((await enter('nona')).room.id.equals(first)).toBe(false)
})

test('sala cheia que a Recepção não sabia: a pessoa ainda consegue entrar', async () => {
  const eight = []
  for (let i = 0; i < 8; i++) eight.push(await enter(`pessoa${i}`))
  const full = await lobby().assign(eight[0]!.userId)
  await lobby().report(full, [eight[0]!.userId])
  expect((await enter('nona')).room.id.equals(eight[0]!.room.id)).toBe(false)
})

test('apelido fora do ASCII chega intacto', async () => {
  const a = await enter('ana')
  const b = await enter('joao', 'João 😀')
  const { jogadores } = await a.socket.next('jogadores')
  expect(jogadores.find((j) => j.id === b.userId)!.apelido).toBe('João 😀')
})

test('só mexe no alarme quando o horário muda', async () => {
  const a = await enter('ana')
  const b = await enter('bia')
  const sigla = await siglaDe(a.room)
  const spy = await runInDurableObject(a.room, (_, ctx) => vi.spyOn(ctx.storage, 'setAlarm'))
  a.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
  await a.socket.next('frase_aceita')
  expect(spy).not.toHaveBeenCalled()
  b.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
  await b.socket.next('frase_aceita')
  expect(spy).toHaveBeenCalledTimes(1)
})

test('mensagem que não muda nada não grava', async () => {
  const a = await enter('ana')
  // Sem robôs pendentes, só a mensagem poderia mudar o estado.
  await runInDurableObject(a.room, (room) => {
    const { state } = (room as unknown as { saved: { state: MatchState } }).saved
    state.botPlan = {}
  })
  const spy = await runInDurableObject(a.room, (_, ctx) => vi.spyOn(ctx.storage, 'put'))
  a.socket.send({ tipo: 'votar', fraseId: 'x' })
  await a.socket.next('erro')
  a.socket.send({ tipo: 'enviar_frase', texto: 'errado' })
  await a.socket.next('frase_recusada')
  expect(spy).not.toHaveBeenCalled()
})

test('quem dispara mensagens é freado, mesmo reconectando, e os outros seguem jogando', async () => {
  const a = await enter('ana')
  const b = await enter('bia')
  const sigla = await siglaDe(a.room)
  const spy = await runInDurableObject(a.room, (_, ctx) => vi.spyOn(ctx.storage, 'put'))
  const flood = (s: TestSocket) => {
    for (let i = 0; i < 100; i++) s.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) + '!'.repeat(i % 5) })
  }
  const blocked = async (s: TestSocket) => {
    while ((await s.next('erro')).codigo !== 'muitas_mensagens');
  }
  flood(a.socket)
  await blocked(a.socket)
  const again = await connect(a.cookie)
  flood(again)
  await blocked(again)
  expect(spy.mock.calls.length).toBeLessThan(30)
  b.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
  await b.socket.next('frase_aceita')
})

test('quem fecha a conexão recebe a confirmação', async () => {
  const a = await enter('ana')
  a.socket.close()
  expect(await a.socket.closed).toBe(1000)
})

describe('porta de entrada', () => {
  test('recusas', async () => {
    const { cookie } = await login('ana')
    const semApelido = (await login('bia', 'x')).cookie
    expect((await openSocket({ upgrade: 'h2c', cookie })).status).toBe(426)
    expect((await openSocket({})).status).toBe(401)
    expect((await openSocket({ cookie: semApelido })).status).toBe(403)
    expect((await openSocket({ cookie, origin: 'https://mal.example' })).status).toBe(403)
    expect((await openSocket({ cookie, origin: ORIGIN })).status).toBe(101)
  })

  test('freia quem abre conexões sem parar', async () => {
    const { cookie } = await login('ana')
    const status: number[] = []
    for (let i = 0; i < 80; i++) status.push((await openSocket({ cookie, 'cf-connecting-ip': '203.0.113.9' })).status)
    expect(status.slice(0, 30)).toEqual(Array(30).fill(101))
    expect(status).toContain(429)
  })

  test('identidade enviada pelo cliente é descartada', async () => {
    const { cookie, userId } = await login('ana')
    const res = await openSocket({ cookie, 'x-usuario': 'outra', 'x-apelido': 'Outra', 'x-sala': 'pt-BR:minha' })
    expect(res.status).toBe(101)
    const state = await stateOf(await roomOf(userId))
    expect(state!.players.filter((p) => !p.isBot).map((p) => [p.id, p.nick])).toEqual([[userId, 'ana']])
  })
})

describe('salas temáticas', () => {
  const universe = pack.universes[0]!

  test('quem escolhe uma sala temática joga só com temas dela', async () => {
    const { cookie, userId } = await login('ana')
    const socket = await connect(cookie, universe.id)
    const { estado } = await socket.next('estado')
    expect(estado.universo).toBe(universe.name)
    expect(universe.themes).toContain(estado.tema)
    const room = env.ROOM.get(env.ROOM.idFromName(await lobby().assign(userId, universe.id)))
    const { usedThemes } = (await stateOf(room))!
    expect(usedThemes).toEqual([estado.tema])
    // Dormir e acordar não faz a sala esquecer o universo.
    await evictDurableObject(room)
    await until(room, socket, 'resultado')
    const next = await until(room, socket, 'escrita')
    expect(next.universo).toBe(universe.name)
    expect(universe.themes).toContain(next.tema)
  })

  test('sala desconhecida leva à geral', async () => {
    const { cookie, userId } = await login('ana')
    await connect(cookie, 'nao-existe')
    expect(humansOf(await stateOf(await roomOf(userId)))).toEqual([userId])
  })

  test('a lista mostra a geral primeiro e quantas pessoas há em cada uma', async () => {
    await connect((await login('ana')).cookie)
    await connect((await login('bia')).cookie, universe.id)
    await connect((await login('caio')).cookie, universe.id)
    const salas = await (await call('GET', '/api/salas')).json<{ id: string; nome: string; jogando: number }[]>()
    expect(salas.map((s) => s.id)).toEqual(['geral', ...pack.universes.map((u) => u.id)])
    expect(salas.slice(0, 3)).toEqual([
      { id: 'geral', nome: 'Sala geral', simbolo: 'geral', jogando: 1 },
      { id: universe.id, nome: universe.name, simbolo: universe.id, jogando: 2 },
      { id: pack.universes[1]!.id, nome: pack.universes[1]!.name, simbolo: pack.universes[1]!.id, jogando: 0 },
    ])
  })
})

describe('conversa', () => {
  const talk = (s: TestSocket, texto: string) => s.send({ tipo: 'conversar', texto })

  test('chega a todos da sala, com autor, e não grava nada por si', async () => {
    const a = await enter('ana')
    const b = await enter('bia')
    const put = await runInDurableObject(a.room, (_, ctx) => vi.spyOn(ctx.storage, 'put'))
    talk(a.socket, ' oi  gente ')
    for (const s of [a.socket, b.socket]) {
      const { mensagens } = await s.next('conversa')
      expect(mensagens).toEqual([{ id: expect.any(String), autorId: a.userId, apelido: 'ana', texto: 'oi gente' }])
    }
    expect(put).not.toHaveBeenCalled()
  })

  test('quem entra recebe só as 30 últimas, mesmo depois de a sala dormir', async () => {
    const a = await enter('ana')
    await runInDurableObject(a.room, async (room, ctx) => {
      const saved = (await ctx.storage.get<Record<string, unknown>>('sala'))!
      const chat = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, autorId: 'x', apelido: 'Xis', texto: `n${i}` }))
      Object.assign((room as unknown as { saved: object }).saved, { ...saved, chat })
    })
    talk(a.socket, 'a mais nova')
    await a.socket.next('conversa')
    await until(a.room, a.socket, 'escrita')
    await evictDurableObject(a.room)
    const { mensagens, anteriores } = await (await enter('bia')).socket.next('conversa')
    expect(anteriores).toBe(true)
    expect(mensagens.map((m) => m.texto)).toEqual([...Array.from({ length: 29 }, (_, i) => `n${i + 1}`), 'a mais nova'])
  })

  test('para na votação e volta no resultado', async () => {
    const a = await enter('ana')
    const sigla = await siglaDe(a.room)
    a.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
    // Todos escreveram: a mesma fase é anunciada de novo, com o fim antecipado.
    expect((await a.socket.next('fase')).fase).toBe('escrita')
    await until(a.room, a.socket, 'votacao')
    talk(a.socket, 'vota na minha')
    expect(await a.socket.next('conversa_recusada')).toEqual({ tipo: 'conversa_recusada', motivo: 'pausa' })
    await until(a.room, a.socket, 'resultado')
    talk(a.socket, 'agora sim')
    expect((await a.socket.next('conversa')).mensagens[0]!.texto).toBe('agora sim')
  })

  test('recusa só avisa quem mandou', async () => {
    const a = await enter('ana')
    const b = await enter('bia')
    talk(a.socket, 'porra')
    expect((await a.socket.next('conversa_recusada')).motivo).toBe('bloqueada')
    talk(a.socket, 'desculpa')
    expect((await b.socket.next('conversa')).mensagens.map((m) => m.texto)).toEqual(['desculpa'])
  })

  test('freia quem dispara, sem gastar a folga das frases', async () => {
    const a = await enter('ana')
    const sigla = await siglaDe(a.room)
    for (let i = 0; i < 40; i++) talk(a.socket, `spam ${i}`)
    expect((await a.socket.next('conversa_recusada')).motivo).toBe('muitas')
    a.socket.send({ tipo: 'enviar_frase', texto: phraseFor(sigla) })
    await a.socket.next('frase_aceita')
  })

  test('some quando a sala esvazia', async () => {
    const a = await enter('ana')
    talk(a.socket, 'tem alguém?')
    await a.socket.next('conversa')
    a.socket.close()
    await vi.waitFor(async () => expect((await stateOf(a.room))!.paused).not.toBeNull())
    await runDurableObjectAlarm(a.room)
    expect(await runInDurableObject(a.room, (room) => (room as unknown as { saved: { chat: unknown[] } }).saved.chat)).toEqual([])
  })
})

describe('sala de amigos', () => {
  const GRUPO = 'abcdefgh23'
  const sala = (nome: string) => env.ROOM.get(env.ROOM.idFromName(nome))
  const entrarCom = async (nome: string, busca: string) => {
    const { cookie, userId } = await login(nome)
    const socket = await connect(cookie, busca)
    return { cookie, userId, socket, hello: await socket.next('estado') }
  }
  const nomes = (hello: { estado: { jogadores: { robo: boolean; apelido: string }[] } }) =>
    hello.estado.jogadores.filter((j) => !j.robo).map((j) => j.apelido)

  test('o mesmo link junta as pessoas; outro link, outro assunto ou nenhum link, não', async () => {
    await entrarCom('ana', `cinema&grupo=${GRUPO}`)
    expect(nomes((await entrarCom('bia', `cinema&grupo=${GRUPO}`)).hello)).toEqual(['ana', 'bia'])
    expect(nomes((await entrarCom('caio', 'cinema&grupo=zzzzzzzz99')).hello)).toEqual(['caio'])
    expect(nomes((await entrarCom('davi', 'cinema')).hello)).toEqual(['davi'])
    expect(nomes((await entrarCom('eva', `geral&grupo=${GRUPO}`)).hello)).toEqual(['eva'])
    const estado = await stateOf(sala(`pt-BR:cinema:~${GRUPO}`))
    expect(pack.universes.find((u) => u.id === 'cinema')!.themes).toContain(estado!.theme)
  })

  test('link estragado é recusado, em vez de levar a uma sala aberta', async () => {
    const { cookie } = await login('ana')
    for (const grupo of ['', 'curto', 'ABCDEFGH23', 'abcdefgh234', 'abc:efgh23']) {
      expect((await openSocket({ cookie }, `cinema&grupo=${grupo}`)).status, grupo).toBe(400)
    }
  })

  test('cheia, avisa quem chegou por último, e quem já está nela pode voltar', async () => {
    const todos = []
    for (let i = 0; i < 8; i++) todos.push(await entrarCom(`amigo${i}`, `geral&grupo=${GRUPO}`))
    const { cookie } = await login('atrasado')
    expect(await (await connect(cookie, `geral&grupo=${GRUPO}`)).closed).toBe(4005)
    expect(nomes((await entrarCom('amigo3', `geral&grupo=${GRUPO}`)).hello)).toHaveLength(8)
  })

  test('uma pessoa não abre salas sem limite, mas sempre volta às que já tem', async () => {
    const { cookie } = await login('ana')
    const grupo = (i: number) => `geral&grupo=aaaaaaaaa${i}`
    // Ao mesmo tempo, para o limite não depender de a sala já ter avisado a Recepção.
    const respostas = await Promise.all([1, 2, 3, 4, 5].map((i) => openSocket({ cookie }, grupo(i))))
    for (const r of respostas) r.webSocket?.accept()
    expect(respostas.map((r) => r.status).sort()).toEqual([101, 101, 101, 429, 429])
    const aberta = respostas.findIndex((r) => r.status === 101) + 1
    await (await connect(cookie, grupo(aberta))).next('estado')
    await (await connect((await login('bia')).cookie, grupo(4))).next('estado')
  })

  test('quem cai volta para a mesma sala, e sair da conta fecha o jogo', async () => {
    const ana = await entrarCom('ana', `geral&grupo=${GRUPO}`)
    await entrarCom('bia', `geral&grupo=${GRUPO}`)
    ana.socket.close()
    const volta = await connect(ana.cookie, `geral&grupo=${GRUPO}`)
    expect(nomes(await volta.next('estado'))).toEqual(['ana', 'bia'])
    await call('POST', '/auth/sair', { headers: { cookie: ana.cookie } })
    expect(await volta.closed).toBe(4004)
  })
})

describe('contagem de partidas', () => {
  const contagem = async () => (await env.DB.prepare('SELECT partidas, acompanhadas, entre_amigos FROM contagem').all()).results
  /** Leva a partida ao fim da última rodada e termina. */
  const terminar = async (room: RoomStub) => {
    await runInDurableObject(room, async (instance) => {
      const { state } = (instance as unknown as { saved: { state: MatchState } }).saved
      state.round = 6
      state.phase = 'resultado'
      for (const p of state.players) p.idleRounds = 0
    })
    await runDurableObjectAlarm(room)
    expect((await stateOf(room))!.phase).toBe('podio')
  }

  test('separa quem jogou só com robôs, com gente e entre amigos', async () => {
    const ana = await enter('ana')
    await terminar(ana.room)
    expect(await contagem()).toEqual([{ partidas: 1, acompanhadas: 0, entre_amigos: 0 }])
    await enter('bia')
    await terminar(ana.room)
    for (const nome of ['caio', 'davi']) await connect((await login(nome)).cookie, 'geral&grupo=abcdefgh23')
    await terminar(env.ROOM.get(env.ROOM.idFromName('pt-BR:~abcdefgh23')))
    expect(await contagem()).toEqual([{ partidas: 3, acompanhadas: 2, entre_amigos: 1 }])
  })

  test('sem o banco, a partida termina do mesmo jeito', async () => {
    const ana = await enter('ana')
    await env.DB.exec('DROP TABLE contagem')
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    await terminar(ana.room)
    expect(erro).toHaveBeenCalled()
    erro.mockRestore()
  })
})

test('bloquear tira a frase da partida, mesmo de quem já saiu da sala', async () => {
  const ana = await enter('ana')
  const bia = await enter('bia')
  const comFrase = (autor: string) =>
    runInDurableObject(ana.room, (instance) => {
      const { state } = (instance as unknown as { saved: { state: MatchState } }).saved
      state.best = { authorId: autor, nick: 'X', text: 'frase', acronym: 'F', theme: 't', votes: 1, points: 10 }
    })
  await comFrase(bia.userId)
  await ana.room.block(bia.userId)
  expect((await stateOf(ana.room))!.best).toBeNull()

  const { userId } = await login('sumida')
  await env.DB.prepare("INSERT INTO bloqueios (usuario_id, apelido, criado_em, criado_por) VALUES (?, 'X', 1, 'teste')").bind(userId).run()
  await comFrase(userId)
  await runDurableObjectAlarm(ana.room)
  expect((await stateOf(ana.room))!.best).toBeNull()
})
