import { formatLongDate, plural } from './format'
import type { Match, MatchEvent, MatchTeam, PenaltyKick, Player, TeamId } from './types'

export interface Score {
  a: number
  b: number
}

export function getTeam(teams: [MatchTeam, MatchTeam], id: TeamId): MatchTeam {
  return teams[0].id === id ? teams[0] : teams[1]
}

export function teamLabel(team: Pick<MatchTeam, 'id' | 'name'>): string {
  return team.name.trim() || (team.id === 'a' ? 'Time A' : 'Time B')
}

export function otherTeamId(id: TeamId): TeamId {
  return id === 'a' ? 'b' : 'a'
}

export function eventScore(events: MatchEvent[]): Score {
  const score: Score = { a: 0, b: 0 }
  for (const event of events) score[event.teamId] += 1
  return score
}

export function winnerId(events: MatchEvent[]): TeamId | null {
  const score = eventScore(events)
  if (score.a === score.b) return null
  return score.a > score.b ? 'a' : 'b'
}

/** Placar dos pênaltis (só cobranças convertidas). Não entra na artilharia. */
export function penaltyScore(kicks: PenaltyKick[] | undefined): Score {
  const score: Score = { a: 0, b: 0 }
  for (const kick of kicks ?? []) if (kick.scored) score[kick.teamId] += 1
  return score
}

/**
 * Vencedor da disputa de pênaltis: melhor de 3 cobranças por time, com
 * decisão antecipada quando o outro não alcança mais; empatado após 3 de
 * cada, morte súbita em pares (só decide com o mesmo número de cobranças).
 */
export function penaltyWinnerId(kicks: PenaltyKick[] | undefined): TeamId | null {
  const list = kicks ?? []
  const taken: Score = { a: 0, b: 0 }
  for (const kick of list) taken[kick.teamId] += 1
  const goals = penaltyScore(list)
  if (taken.a <= 3 && taken.b <= 3) {
    if (goals.a > goals.b + (3 - taken.b)) return 'a'
    if (goals.b > goals.a + (3 - taken.a)) return 'b'
    return null
  }
  if (taken.a === taken.b && goals.a !== goals.b) return goals.a > goals.b ? 'a' : 'b'
  return null
}

/** Próximo time a bater nos pênaltis (alternado, começando pelo time A). */
export function nextPenaltyTeam(kicks: PenaltyKick[] | undefined): TeamId {
  const taken: Score = { a: 0, b: 0 }
  for (const kick of kicks ?? []) taken[kick.teamId] += 1
  return taken.a <= taken.b ? 'a' : 'b'
}

/**
 * Vencedor da partida: pelo placar; empatado, pelos pênaltis quando houve
 * disputa. É este vencedor que vale para fila, tabela, vitórias e ranking.
 */
export function matchWinnerId(match: Pick<Match, 'events' | 'penalties'>): TeamId | null {
  return winnerId(match.events) ?? penaltyWinnerId(match.penalties)
}

export interface PlayerHighlight {
  id: string
  name: string
  value: number
}

export function goalTally(events: MatchEvent[]): Map<string, PlayerHighlight> {
  const tally = new Map<string, PlayerHighlight>()
  for (const event of events) {
    if (event.ownGoal) continue
    const current = tally.get(event.scorerId)
    tally.set(event.scorerId, {
      id: event.scorerId,
      name: event.scorerName,
      value: (current?.value ?? 0) + 1,
    })
  }
  return tally
}

export function assistTally(events: MatchEvent[]): Map<string, PlayerHighlight> {
  const tally = new Map<string, PlayerHighlight>()
  for (const event of events) {
    if (event.ownGoal || !event.assistId || !event.assistName) continue
    const current = tally.get(event.assistId)
    tally.set(event.assistId, {
      id: event.assistId,
      name: event.assistName,
      value: (current?.value ?? 0) + 1,
    })
  }
  return tally
}

function topOf(tally: Map<string, PlayerHighlight>): PlayerHighlight | null {
  let best: PlayerHighlight | null = null
  for (const item of tally.values()) {
    if (!best || item.value > best.value) best = item
  }
  return best
}

export interface DayHighlights {
  score: Score
  penalties: Score | null
  winner: MatchTeam | null
  topScorer: PlayerHighlight | null
  topAssist: PlayerHighlight | null
}

export function computeDayHighlights(
  events: MatchEvent[],
  teams: [MatchTeam, MatchTeam],
  penalties?: PenaltyKick[],
): DayHighlights {
  const winner = winnerId(events) ?? penaltyWinnerId(penalties)
  return {
    score: eventScore(events),
    penalties: penalties && penalties.length > 0 ? penaltyScore(penalties) : null,
    winner: winner ? getTeam(teams, winner) : null,
    topScorer: topOf(goalTally(events)),
    topAssist: topOf(assistTally(events)),
  }
}

export interface RecordValue {
  playerId: string
  name: string
  value: number
}

export interface BiggestWin {
  matchId: string
  endedAt: number
  winnerName: string
  loserName: string
  winnerGoals: number
  loserGoals: number
  diff: number
}

export interface Records {
  topScorer: RecordValue | null
  topAssist: RecordValue | null
  mostWins: RecordValue | null
  biggestWin: BiggestWin | null
}

function bump(map: Map<string, RecordValue>, id: string, name: string) {
  const current = map.get(id)
  map.set(id, { playerId: id, name, value: (current?.value ?? 0) + 1 })
}

function bestOf(map: Map<string, RecordValue>): RecordValue | null {
  let best: RecordValue | null = null
  for (const item of map.values()) {
    if (!best || item.value > best.value) best = item
  }
  return best
}

export function computeRecords(matches: Match[]): Records {
  const goals = new Map<string, RecordValue>()
  const assists = new Map<string, RecordValue>()
  const wins = new Map<string, RecordValue>()
  let biggestWin: BiggestWin | null = null

  const ordered = [...matches].sort((x, y) => x.endedAt - y.endedAt)

  for (const match of ordered) {
    for (const event of match.events) {
      if (!event.ownGoal) bump(goals, event.scorerId, event.scorerName)
      if (event.assistId && event.assistName) bump(assists, event.assistId, event.assistName)
    }

    const champion = matchWinnerId(match)
    const score = eventScore(match.events)
    if (champion) {
      for (const player of getTeam(match.teams, champion).roster) {
        bump(wins, player.id, player.name)
      }
      const diff = Math.abs(score.a - score.b)
      if (!biggestWin || diff > biggestWin.diff) {
        const loser = getTeam(match.teams, otherTeamId(champion))
        biggestWin = {
          matchId: match.id,
          endedAt: match.endedAt,
          winnerName: teamLabel(getTeam(match.teams, champion)),
          loserName: teamLabel(loser),
          winnerGoals: Math.max(score.a, score.b),
          loserGoals: Math.min(score.a, score.b),
          diff,
        }
      }
    }
  }

  return {
    topScorer: bestOf(goals),
    topAssist: bestOf(assists),
    mostWins: bestOf(wins),
    biggestWin,
  }
}

export interface PlayerTotals {
  partidas: number
  gols: number
  assistencias: number
  vitorias: number
}

export function aggregatePlayers(players: Player[], matches: Match[]): Record<string, PlayerTotals> {
  const totals: Record<string, PlayerTotals> = {}
  for (const player of players) {
    totals[player.id] = { partidas: 0, gols: 0, assistencias: 0, vitorias: 0 }
  }

  for (const match of matches) {
    const champion = matchWinnerId(match)
    for (const team of match.teams) {
      for (const member of team.roster) {
        const row = totals[member.id]
        if (!row) continue
        row.partidas += 1
        if (champion === team.id) row.vitorias += 1
      }
    }
    for (const event of match.events) {
      if (!event.ownGoal) {
        const scorer = totals[event.scorerId]
        if (scorer) scorer.gols += 1
      }
      if (event.assistId) {
        const assist = totals[event.assistId]
        if (assist) assist.assistencias += 1
      }
    }
  }

  return totals
}

export interface RankingRow {
  playerId: string
  name: string
  partidas: number
  gols: number
  assistencias: number
  vitorias: number
}

export function buildRanking(matches: Match[]): RankingRow[] {
  const rows = new Map<string, RankingRow>()

  const ensure = (id: string, name: string): RankingRow => {
    const current = rows.get(id)
    if (current) {
      current.name = name
      return current
    }
    const next: RankingRow = { playerId: id, name, partidas: 0, gols: 0, assistencias: 0, vitorias: 0 }
    rows.set(id, next)
    return next
  }

  const ordered = [...matches].sort((x, y) => x.endedAt - y.endedAt)

  for (const match of ordered) {
    const champion = matchWinnerId(match)
    for (const team of match.teams) {
      for (const member of team.roster) {
        const row = ensure(member.id, member.name)
        row.partidas += 1
        if (champion === team.id) row.vitorias += 1
      }
    }
    for (const event of match.events) {
      if (!event.ownGoal) ensure(event.scorerId, event.scorerName).gols += 1
      if (event.assistId && event.assistName) {
        ensure(event.assistId, event.assistName).assistencias += 1
      }
    }
  }

  return [...rows.values()]
}

export const SEASON_POINTS = { gol: 3, assistencia: 2, vitoria: 1 } as const

export interface SeasonRankingRow extends RankingRow {
  pontos: number
}

/** Ranking da temporada: gol vale 3, assistência vale 2 e vitória vale 1. */
export function buildSeasonRanking(matches: Match[]): SeasonRankingRow[] {
  return buildRanking(matches)
    .map((row) => ({
      ...row,
      pontos:
        row.gols * SEASON_POINTS.gol +
        row.assistencias * SEASON_POINTS.assistencia +
        row.vitorias * SEASON_POINTS.vitoria,
    }))
    .sort(
      (x, y) =>
        y.pontos - x.pontos ||
        y.gols - x.gols ||
        y.assistencias - x.assistencias ||
        y.vitorias - x.vitorias ||
        x.name.localeCompare(y.name, 'pt-BR', { sensitivity: 'base' }),
    )
}

export function buildShareText(match: Match): string {
  const highlights = computeDayHighlights(match.events, match.teams, match.penalties)
  const [teamA, teamB] = match.teams
  const lines = [
    `⚽ *Pelada Bom de Bola!* — ${formatLongDate(match.endedAt)}`,
    '',
    `*${teamLabel(teamA)} ${highlights.score.a} x ${highlights.score.b} ${teamLabel(teamB)}*`,
  ]
  if (match.pelada) lines.push(`${match.pelada.name} · Jogo ${match.pelada.number}`)
  if (highlights.penalties) {
    lines.push(`🥅 Pênaltis: *${highlights.penalties.a} x ${highlights.penalties.b}*`)
  }
  lines.push('')
  if (highlights.winner) lines.push(`🏆 Melhor time do dia: *${teamLabel(highlights.winner)}*`)
  else lines.push('🤝 Empate no placar')
  if (highlights.topScorer) {
    lines.push(
      `🎯 Artilheiro: *${highlights.topScorer.name}* (${plural(highlights.topScorer.value, 'gol', 'gols')})`,
    )
  }
  if (highlights.topAssist) {
    lines.push(
      `🅰️ Garçom: *${highlights.topAssist.name}* (${plural(highlights.topAssist.value, 'assistência', 'assistências')})`,
    )
  }
  return lines.join('\n')
}
