import { plural, uid } from './format'
import { eventScore } from './stats'
import {
  POSICOES,
  playerNivel,
  type Match,
  type Pelada,
  type PeladaTeam,
  type Posicao,
  type TeamPlayer,
} from './types'

export const MIN_PELADA_TEAMS = 2
export const MAX_PELADA_TEAMS = 8
export const POINTS_WIN = 3
export const POINTS_DRAW = 1

export function defaultTeamName(index: number): string {
  return `Time ${index + 1}`
}

export function peladaTeam(pelada: Pelada, teamId: string): PeladaTeam | undefined {
  return pelada.teams.find((team) => team.id === teamId)
}

export function formatGoalDiff(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}

export interface PeladaFixture {
  /** Número do próximo jogo (1, 2, 3...). */
  number: number
  homeId: string
  awayId: string
}

export interface PeladaBoard {
  /** Fila de espera depois do confronto montado: o primeiro é o próximo a entrar. */
  waiting: string[]
  next: { homeId: string; awayId: string } | null
}

/**
 * Quem ganha fica: o vencedor continua em campo e recebe o primeiro time da
 * fila, enquanto o perdedor vai para o fim dela. Em empate os dois saem e dão
 * lugar aos próximos. A fila é sempre recalculada a partir dos resultados, então
 * apagar um jogo do histórico reorganiza a pelada sozinho.
 */
export function buildPeladaBoard(pelada: Pelada, matches: Match[]): PeladaBoard {
  const teamIds = pelada.teams.map((team) => team.id)
  if (teamIds.length < MIN_PELADA_TEAMS) return { waiting: [], next: null }

  let onField: [string, string] = [teamIds[0], teamIds[1]]
  let waiting = teamIds.slice(2)
  const matchById = new Map(matches.map((match) => [match.id, match]))

  for (const game of pelada.games) {
    const match = matchById.get(game.matchId)
    if (!match) continue

    const score = eventScore(match.events)
    const winner = score.a === score.b ? null : score.a > score.b ? game.homeId : game.awayId

    // Os dois times do jogo saem da fila antes de qualquer coisa (protege contra
    // jogos antigos apagados e reindexados).
    waiting = waiting.filter((id) => id !== game.homeId && id !== game.awayId)

    if (winner) {
      const loser = winner === game.homeId ? game.awayId : game.homeId
      waiting = [...waiting, loser]
      const challenger = waiting.shift() ?? loser
      onField = [winner, challenger]
    } else {
      waiting = [...waiting, game.homeId, game.awayId]
      const first = waiting.shift() ?? game.homeId
      const second = waiting.shift() ?? game.awayId
      onField = [first, second]
    }
  }

  return { waiting, next: { homeId: onField[0], awayId: onField[1] } }
}

export interface StandingRow {
  teamId: string
  name: string
  position: number
  played: number
  wins: number
  draws: number
  losses: number
  goalsFor: number
  goalsAgainst: number
  goalDiff: number
  points: number
}

export interface PeladaStatus {
  standings: StandingRow[]
  playedGames: number
  complete: boolean
  champion: StandingRow | null
  /** Próximo confronto enquanto a pelada não foi encerrada. */
  nextGame: PeladaFixture | null
  /** Times esperando na fila, na ordem em que vão entrar. */
  waiting: string[]
}

export function computeStandings(pelada: Pelada, matches: Match[]): StandingRow[] {
  const rows = new Map<string, StandingRow>()
  for (const team of pelada.teams) {
    rows.set(team.id, {
      teamId: team.id,
      name: team.name,
      position: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
    })
  }

  const matchById = new Map(matches.map((match) => [match.id, match]))
  for (const game of pelada.games) {
    const match = matchById.get(game.matchId)
    if (!match) continue
    const home = rows.get(game.homeId)
    const away = rows.get(game.awayId)
    if (!home || !away) continue

    // O time da casa ocupa o lado "a" da partida e o visitante o lado "b".
    const score = eventScore(match.events)
    home.played += 1
    away.played += 1
    home.goalsFor += score.a
    home.goalsAgainst += score.b
    away.goalsFor += score.b
    away.goalsAgainst += score.a

    if (score.a > score.b) {
      home.wins += 1
      home.points += POINTS_WIN
      away.losses += 1
    } else if (score.b > score.a) {
      away.wins += 1
      away.points += POINTS_WIN
      home.losses += 1
    } else {
      home.draws += 1
      away.draws += 1
      home.points += POINTS_DRAW
      away.points += POINTS_DRAW
    }
  }

  const sorted = [...rows.values()].sort((x, y) => {
    const diff =
      y.points - x.points ||
      y.wins - x.wins ||
      y.goalsFor - y.goalsAgainst - (x.goalsFor - x.goalsAgainst) ||
      y.goalsFor - x.goalsFor
    if (diff !== 0) return diff
    return x.name.localeCompare(y.name, 'pt-BR', { sensitivity: 'base' })
  })
  sorted.forEach((row, index) => {
    row.goalDiff = row.goalsFor - row.goalsAgainst
    row.position = index + 1
  })
  return sorted
}

export function getPeladaStatus(pelada: Pelada, matches: Match[]): PeladaStatus {
  const standings = computeStandings(pelada, matches)
  const matchIds = new Set(matches.map((match) => match.id))
  const playedGames = pelada.games.filter((game) => matchIds.has(game.matchId)).length
  const complete = pelada.finishedAt != null
  const board = buildPeladaBoard(pelada, matches)
  const champion = complete && playedGames > 0 ? standings[0] : null

  return {
    standings,
    playedGames,
    complete,
    champion,
    nextGame: complete || !board.next ? null : { number: playedGames + 1, ...board.next },
    waiting: board.waiting,
  }
}

export function buildPeladaShareText(pelada: Pelada, matches: Match[]): string {
  const status = getPeladaStatus(pelada, matches)
  const lines = [
    `⚽ *${pelada.name}* — quem ganha fica`,
    `${plural(status.playedGames, 'jogo disputado', 'jogos disputados')} · ${plural(pelada.teams.length, 'time', 'times')}`,
    '',
  ]
  if (status.champion) {
    lines.push(`🏆 Campeão: *${status.champion.name}* (${plural(status.champion.points, 'ponto', 'pontos')})`)
    lines.push('')
  }
  for (const row of status.standings) {
    lines.push(
      `${row.position}. ${row.name} — ${row.points} pts · ${row.wins}V ${row.draws}E ${row.losses}D · saldo ${formatGoalDiff(row.goalDiff)}`,
    )
  }
  return lines.join('\n')
}

export interface DraftPlayer extends TeamPlayer {
  posicao?: Posicao
  nivel?: number
}

export interface DraftTeam {
  key: string
  name: string
  roster: DraftPlayer[]
}

export interface DraftDrawPick {
  playerId: string
  playerName: string
  posicao?: Posicao
  teamIndex: number
}

export interface DraftDraw {
  teams: DraftTeam[]
  order: DraftDrawPick[]
}

interface DraftCandidate {
  id: string
  name: string
  posicao?: Posicao
  nivel?: number
}

/** Força somada dos níveis de um time no sorteio. */
export function draftTeamStrength(roster: { nivel?: number }[]): number {
  return roster.reduce((sum, member) => sum + playerNivel(member), 0)
}

const KNOWN_POSITIONS = new Set<string>(POSICOES)

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

const DRAW_POSITIONS: Posicao[] = POSICOES.filter((posicao) => posicao !== 'Goleiro')

/**
 * Monta os times com os goleiros fixos: o primeiro goleiro convocado fica no Time 1, o segundo no
 * Time 2 e assim por diante, sem sorteio. Os demais convocados são distribuídos por posição —
 * defensores, meias, atacantes e, por fim, quem está sem posição ou é goleiro excedente — do maior
 * nível para o menor (empates no nível são sorteados), sempre para o time com menor força somada
 * que ainda tem vaga. Assim os times ficam equilibrados por nível sem perder a aleatoriedade.
 * `order` registra só a sequência sorteada, para a revelação.
 */
export function drawDraftTeams(
  selected: DraftCandidate[],
  teamCount: number,
  previous?: DraftTeam[],
): DraftDraw {
  const teams: DraftTeam[] = Array.from({ length: teamCount }, (_, index) => ({
    key: previous?.[index]?.key ?? uid(),
    name: previous?.[index]?.name ?? defaultTeamName(index),
    roster: [],
  }))

  const baseSize = Math.floor(selected.length / teamCount)
  const extraTeams = new Set(shuffle(teams.map((_, index) => index)).slice(0, selected.length % teamCount))
  const capacity = teams.map((_, index) => baseSize + (extraTeams.has(index) ? 1 : 0))

  const goalkeepers = selected.filter((player) => player.posicao === 'Goleiro')
  const fixedGoalkeepers = goalkeepers.slice(0, teamCount)
  const fixedIds = new Set(fixedGoalkeepers.map((player) => player.id))
  fixedGoalkeepers.forEach((player, teamIndex) => {
    teams[teamIndex].roster.push({
      id: player.id,
      name: player.name,
      posicao: player.posicao,
      nivel: playerNivel(player),
    })
  })

  const pool = selected.filter((player) => !fixedIds.has(player.id))
  // Maior nível primeiro; dentro do mesmo nível a ordem é sorteada.
  const byNivel = (players: DraftCandidate[]) =>
    shuffle(players).sort((x, y) => playerNivel(y) - playerNivel(x))
  const groups: { posicao?: Posicao; players: DraftCandidate[] }[] = DRAW_POSITIONS.map((posicao) => ({
    posicao,
    players: byNivel(pool.filter((player) => player.posicao === posicao)),
  }))
  groups.push({
    players: byNivel(
      pool.filter((player) => !player.posicao || !DRAW_POSITIONS.includes(player.posicao)),
    ),
  })

  const order: DraftDrawPick[] = []
  for (const group of groups) {
    for (const player of group.players) {
      // Time com vaga e menor força somada; empate na força vai para o time com menos
      // jogadores e, persistindo o empate, o sorteio decide.
      const candidates = shuffle(teams.map((_, index) => index)).filter(
        (index) => teams[index].roster.length < capacity[index],
      )
      if (candidates.length === 0) break
      candidates.sort(
        (x, y) =>
          draftTeamStrength(teams[x].roster) - draftTeamStrength(teams[y].roster) ||
          teams[x].roster.length - teams[y].roster.length,
      )
      const teamIndex = candidates[0]
      const memberPosicao =
        group.posicao ?? (player.posicao && KNOWN_POSITIONS.has(player.posicao) ? player.posicao : undefined)
      teams[teamIndex].roster.push({
        id: player.id,
        name: player.name,
        posicao: memberPosicao,
        nivel: playerNivel(player),
      })
      order.push({ playerId: player.id, playerName: player.name, posicao: group.posicao, teamIndex })
    }
  }

  return { teams, order }
}
