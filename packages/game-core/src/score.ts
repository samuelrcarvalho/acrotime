export interface Phrase {
  id: string
  authorId: string
  text: string
  at: number
}

export interface PhraseResult {
  phraseId: string
  authorId: string
  text: string
  /** Votos recebidos, mesmo se anulados, para exibição. */
  votes: number
  /** O autor não votou: nada do que a frase recebeu conta. */
  annulled: boolean
  mostVoted: boolean
  fastest: boolean
  points: number
}

const PER_VOTE = 10
const MOST_VOTED = 20
const FASTEST = 5
const SINGLE_PHRASE = 10

export function scoreRound(phrases: Phrase[], votes: Record<string, string>): PhraseResult[] {
  if (phrases.length === 1) {
    const p = phrases[0]!
    return [{
      phraseId: p.id, authorId: p.authorId, text: p.text,
      votes: 0, annulled: false, mostVoted: false, fastest: false, points: SINGLE_PHRASE,
    }]
  }

  const valid = Object.entries(votes).filter(([voter, id]) =>
    phrases.some((p) => p.id === id && p.authorId !== voter),
  )
  const voters = new Set(valid.map(([voter]) => voter))
  const received = (p: Phrase) => valid.filter(([, id]) => id === p.id).length

  const inPlay = phrases.filter((p) => voters.has(p.authorId) && received(p) > 0)
  const top = Math.max(0, ...inPlay.map(received))
  const earliest = Math.min(...inPlay.map((p) => p.at))
  // Só uma frase leva a rapidez, mesmo com horários idênticos.
  const fastestId = inPlay.find((p) => p.at === earliest)?.id

  return phrases.map((p) => {
    const count = received(p)
    const counts = inPlay.includes(p)
    const mostVoted = counts && count === top
    const fastest = p.id === fastestId
    return {
      phraseId: p.id, authorId: p.authorId, text: p.text,
      votes: count, annulled: !voters.has(p.authorId), mostVoted, fastest,
      points: counts ? count * PER_VOTE + (mostVoted ? MOST_VOTED : 0) + (fastest ? FASTEST : 0) : 0,
    }
  })
}

interface Contender {
  id: string
  isBot: boolean
  score: number
  votesReceived: number
  roundsWon: number
}

export function champions(players: Contender[]): string[] {
  const compare = (a: Contender, b: Contender) =>
    b.score - a.score || b.votesReceived - a.votesReceived || b.roundsWon - a.roundsWon
  const ranked = players.filter((p) => !p.isBot && p.score > 0).sort(compare)
  return ranked.filter((p) => compare(p, ranked[0]!) === 0).map((p) => p.id)
}
