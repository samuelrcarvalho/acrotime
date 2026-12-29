import { getPack, hasBlockedTerm, TOTAL_ROUNDS, type LanguagePack } from '@acrotime/game-core'
import { SALAS } from './site/salas'

const base = getPack('pt-BR')!
export const GERAL = 'geral'
const CACHE_MS = 60_000
/** Um tema por rodada, para não repetir na partida. */
const MIN_TEMAS = TOTAL_ROUNDS
const MAX_TEMAS = 500
const MAX_TEMA = 80

export interface Sala {
  id: string
  nome: string
  /** Linha curta do cartão. */
  resumo: string
  texto: string
  /** Os que começam com # estão desligados. */
  temas: string[]
  ativa: boolean
  /** 0 enquanto a sala é a que veio com o jogo; serve para um administrador não apagar a mudança do outro. */
  versao: number
}

interface Linha extends Omit<Sala, 'temas' | 'ativa'> {
  temas: string
  ativa: number
}

const originais: Sala[] = [
  { id: GERAL, name: 'Sala geral', themes: base.themes },
  ...base.universes,
].map(({ id, name, themes }) => ({
  id, nome: name, resumo: SALAS[id]!.resumo, texto: SALAS[id]!.texto, temas: themes, ativa: true, versao: 0,
}))

export const nomeOriginal = (id: string) => originais.find((s) => s.id === id)?.nome ?? null
export const temasLigados = (sala: Sala) => sala.temas.filter((t) => !t.startsWith('#'))

/** Memória deste processo: poupa leituras do banco. Outros processos veem a mudança em até um minuto. */
let guardado: { ate: number; salas: Sala[] } | null = null
export const esquecerCatalogo = () => { guardado = null }

async function ler(db: D1Database): Promise<Sala[]> {
  const { results } = await db.prepare('SELECT id, nome, resumo, texto, temas, ativa, versao FROM salas ORDER BY criada_em, id').all<Linha>()
  const mudadas = new Map(results.map((l) => [l.id, { ...l, temas: JSON.parse(l.temas) as string[], ativa: l.ativa === 1 }]))
  const salas = originais.map((s) => mudadas.get(s.id) ?? s)
  return [...salas, ...[...mudadas.values()].filter((s) => nomeOriginal(s.id) === null)]
}

/** Todas as salas, com a geral primeiro. Se o banco falhar, valem as últimas lidas ou as que vieram com o jogo. */
export async function lerCatalogo(db: D1Database): Promise<Sala[]> {
  if (guardado && guardado.ate > Date.now()) return guardado.salas
  try {
    const salas = await ler(db)
    guardado = { ate: Date.now() + CACHE_MS, salas }
    return salas
  } catch (error) {
    console.error('falha ao ler as salas', error)
    return guardado?.salas ?? originais
  }
}

/** Para a administração: direto do banco, e com erro se ele falhar. */
export const lerSemCache = ler

/** Pacote do idioma com os temas e as salas do momento. */
export function pacoteDe(salas: Sala[]): LanguagePack {
  const geral = salas.find((s) => s.id === GERAL)!
  return {
    ...base,
    themes: temasLigados(geral),
    universes: salas.filter((s) => s.ativa && s.id !== GERAL).map((s) => ({ id: s.id, name: s.nome, themes: temasLigados(s) })),
  }
}

/** "Cozinha da Vó" vira "cozinha-da-vo". Vai no endereço da página e no nome das salas do jogo. */
const enderecoDe = (nome: string) =>
  nome.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export type Salvamento = { ok: true; id: string; versao: number } | { ok: false; status: 400 | 409; motivo: string }
const recusa = (motivo: string, status: 400 | 409 = 400): Salvamento => ({ ok: false, status, motivo })

const limpo = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

export async function salvarSala(db: D1Database, dados: Record<string, unknown>, email: string, agora: number): Promise<Salvamento> {
  const [nome, resumo, texto] = [limpo(dados.nome), limpo(dados.resumo), limpo(dados.texto)]
  if (nome.length < 3 || nome.length > 30 || !enderecoDe(nome)) return recusa('O nome precisa ter de 3 a 30 caracteres.')
  if (resumo.length < 3 || resumo.length > 60) return recusa('O resumo precisa ter de 3 a 60 caracteres.')
  if (texto.length < 3 || texto.length > 400) return recusa('O texto precisa ter de 3 a 400 caracteres.')
  if (!Array.isArray(dados.temas)) return recusa('Faltou a lista de temas.')
  const temas = [...new Set(dados.temas.map(limpo).filter((t) => t !== '' && t !== '#'))]
  const longo = temas.find((t) => t.length > MAX_TEMA)
  if (longo) return recusa(`Cada tema pode ter até ${MAX_TEMA} caracteres. Este passou: “${longo.slice(0, 40)}…”`)
  if (temas.length > MAX_TEMAS) return recusa(`O limite é de ${MAX_TEMAS} temas por sala.`)
  if (temas.filter((t) => !t.startsWith('#')).length < MIN_TEMAS) return recusa(`A sala precisa de pelo menos ${MIN_TEMAS} temas ligados.`)
  const feio = [nome, resumo, texto, ...temas].find((t) => hasBlockedTerm(t, base))
  if (feio) return recusa(`Tem uma palavra que não é aceita em “${feio.slice(0, 40)}”.`)
  const ativa = dados.ativa === true
  const versao = Number.isInteger(dados.versao) ? (dados.versao as number) : 0

  const salas = await ler(db)
  const criando = dados.id === null
  const id = criando ? enderecoDe(nome) : String(dados.id)
  const existe = salas.some((s) => s.id === id)
  if (criando && existe) return recusa('Já existe uma sala com esse nome.')
  if (!criando && !existe) return recusa('Essa sala não existe.')
  if (id === GERAL && !ativa) return recusa('A sala geral não pode ser desligada.')

  const { meta } = versao === 0
    ? await db.prepare(
        `INSERT INTO salas (id, nome, resumo, texto, temas, ativa, versao, criada_em, mudada_em, mudada_por)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?) ON CONFLICT (id) DO NOTHING`)
        .bind(id, nome, resumo, texto, JSON.stringify(temas), ativa ? 1 : 0, agora, agora, email).run()
    : await db.prepare(
        `UPDATE salas SET nome = ?, resumo = ?, texto = ?, temas = ?, ativa = ?, versao = versao + 1, mudada_em = ?, mudada_por = ?
         WHERE id = ? AND versao = ?`)
        .bind(nome, resumo, texto, JSON.stringify(temas), ativa ? 1 : 0, agora, email, id, versao).run()
  if (meta.changes === 0) return recusa('Outra pessoa mudou esta sala agora há pouco. Recarregue a página e refaça a mudança.', 409)
  esquecerCatalogo()
  return { ok: true, id, versao: versao + 1 }
}
