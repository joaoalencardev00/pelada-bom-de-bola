import { plural, uid } from './format'
import { eventScore, matchWinnerId } from './stats'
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
/** Mínimo de jogadores de linha por equipe, mais o goleiro coringa. */
export const MIN_LINE_PER_TEAM = 5
/** Mínimo de jogadores de linha para fechar 2 equipes de 5. */
export const MIN_LINE_PLAYERS = MIN_PELADA_TEAMS * MIN_LINE_PER_TEAM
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

    const winnerSide = matchWinnerId(match)
    const winner = winnerSide ? (winnerSide === 'a' ? game.homeId : game.awayId) : null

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

    const winnerSide = matchWinnerId(match)
    if (winnerSide === 'a') {
      home.wins += 1
      home.points += POINTS_WIN
      away.losses += 1
    } else if (winnerSide === 'b') {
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
  /** Goleiros coringas: fora dos times, revezam para quem está em quadra. */
  goalkeepers: DraftPlayer[]
  /** Jogadores de linha que ficaram de fora/reserva nesta formação. */
  reserves: DraftPlayer[]
}

export interface FormationOption {
  teams: number
  perTeam: number
  reserves: number
}

/**
 * Possibilidades de formação a partir de quem confirmou de linha (goleiros
 * fora da conta, como coringas): quantas equipes e quantas pessoas de linha
 * por equipe, sempre com pelo menos 5 de linha por equipe (+ goleiro),
 * incluindo quantos ficam de reserva quando a divisão não fecha. Para cada
 * número de equipes entram a formação mais cheia que cabe e a mínima de 5,
 * quando são diferentes. Opções sem ninguém de fora vêm primeiro; depois,
 * menos reservas e equipes mais cheias. Com menos de 10 de linha não fecha
 * nem 2 equipes de 5, então não há opção válida.
 */
export function formationOptions(lineCount: number): FormationOption[] {
  if (lineCount < MIN_LINE_PLAYERS) return []
  const maxTeams = Math.min(MAX_PELADA_TEAMS, Math.floor(lineCount / MIN_LINE_PER_TEAM))
  const options: FormationOption[] = []
  for (let teams = MIN_PELADA_TEAMS; teams <= maxTeams; teams += 1) {
    const fullest = Math.floor(lineCount / teams)
    for (const perTeam of new Set([fullest, MIN_LINE_PER_TEAM])) {
      options.push({ teams, perTeam, reserves: lineCount - teams * perTeam })
    }
  }
  return options.sort(
    (a, b) => a.reserves - b.reserves || b.perTeam - a.perTeam || b.teams - a.teams,
  )
}

/**
 * Ajusta uma formação desejada (ex.: salva da última pelada, ou escolhida
 * antes de alguém desconfirmar) para a válida mais perto que cabe em quem
 * confirmou de linha: equipes limitadas a confirmados ÷ 5 e nunca menos de
 * 5 de linha por equipe. Com menos de 10 de linha, devolve a formação mínima
 * 2 x 5 apenas como referência — ela não cabe e não deve ser sorteada.
 */
export function clampFormation(lineCount: number, teams: number, perTeam: number): FormationOption {
  if (lineCount < MIN_LINE_PLAYERS) {
    return { teams: MIN_PELADA_TEAMS, perTeam: MIN_LINE_PER_TEAM, reserves: 0 }
  }
  const maxTeams = Math.min(MAX_PELADA_TEAMS, Math.floor(lineCount / MIN_LINE_PER_TEAM))
  const nextTeams = Math.min(maxTeams, Math.max(MIN_PELADA_TEAMS, Math.round(teams) || MIN_PELADA_TEAMS))
  const maxPerTeam = Math.floor(lineCount / nextTeams)
  const nextPerTeam = Math.min(
    maxPerTeam,
    Math.max(MIN_LINE_PER_TEAM, Math.round(perTeam) || MIN_LINE_PER_TEAM),
  )
  return { teams: nextTeams, perTeam: nextPerTeam, reserves: lineCount - nextTeams * nextPerTeam }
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

/**
 * Diferença de força entre o time mais forte e o mais fraco (soma das
 * estrelas). 0 = equilíbrio perfeito. É o número que a tela de times mostra
 * para a galera conferir que o sorteio ficou justo.
 */
export function strengthSpread(rosters: { nivel?: number }[][]): number {
  if (rosters.length < 2) return 0
  const strengths = rosters.map(draftTeamStrength)
  return Math.max(...strengths) - Math.min(...strengths)
}

export interface BalancePlayer {
  id: string
  nivel?: number
  posicao?: Posicao
}

export interface BalanceOptions {
  /** Vagas por time (índice = time). A soma deve cobrir fixos + sorteados. */
  capacities: number[]
  /** Jogadores já presos a um time (ex.: goleiros fixos), por índice de time. */
  fixed?: BalancePlayer[][]
}

/**
 * Qualidade de uma divisão, comparada em ordem: primeiro a diferença de força
 * entre o time mais forte e o mais fraco, depois o quanto as forças fogem da
 * média, e por último o desequilíbrio de posições entre os times.
 */
type BalanceScore = [spread: number, variance: number, positionPenalty: number]

function compareScore(x: BalanceScore, y: BalanceScore): number {
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}

const POSITION_INDEX = new Map<string, number>(POSICOES.map((posicao, index) => [posicao, index]))
const POSITION_SLOTS = POSICOES.length + 1 // última casa = sem posição

function positionSlot(player: BalancePlayer): number {
  return player.posicao ? (POSITION_INDEX.get(player.posicao) ?? POSITION_SLOTS - 1) : POSITION_SLOTS - 1
}

/**
 * Distribui `pool` entre os times buscando a divisão mais equilibrada possível
 * na soma das estrelas, respeitando as vagas de cada time e os jogadores fixos.
 *
 * Como funciona: gera muitas distribuições candidatas aleatórias (ordem de
 * entrada embaralhada com viés para os mais fortes primeiro, escolha do time
 * com ruído) e melhora as melhores com trocas locais entre times sempre que a
 * troca reduz a diferença de força. Entre divisões igualmente boas, a escolha
 * final é sorteada — sortear de novo gera outra divisão equilibrada, não a
 * mesma. Retorna, para cada jogador de `pool` (na mesma ordem), o índice do
 * time dele.
 */
export function balanceTeamsByStars(pool: BalancePlayer[], options: BalanceOptions): number[] {
  const teamCount = options.capacities.length
  if (teamCount === 0) return pool.map(() => 0)
  if (teamCount === 1 || pool.length === 0) return pool.map(() => 0)

  const fixed = options.fixed ?? []
  const fixedStrength = Array.from({ length: teamCount }, (_, team) =>
    (fixed[team] ?? []).reduce((sum, player) => sum + playerNivel(player), 0),
  )
  const fixedSize = Array.from({ length: teamCount }, (_, team) => (fixed[team] ?? []).length)
  const fixedPositions = Array.from({ length: teamCount }, (_, team) => {
    const counts = new Array<number>(POSITION_SLOTS).fill(0)
    for (const player of fixed[team] ?? []) counts[positionSlot(player)] += 1
    return counts
  })
  const totalStrength =
    fixedStrength.reduce((sum, value) => sum + value, 0) +
    pool.reduce((sum, player) => sum + playerNivel(player), 0)
  const meanStrength = totalStrength / teamCount

  function scoreOf(assignment: number[]): BalanceScore {
    const strengths = [...fixedStrength]
    const positions = fixedPositions.map((counts) => [...counts])
    assignment.forEach((team, index) => {
      strengths[team] += playerNivel(pool[index])
      positions[team][positionSlot(pool[index])] += 1
    })
    const spread = Math.max(...strengths) - Math.min(...strengths)
    const variance = strengths.reduce((sum, value) => sum + (value - meanStrength) ** 2, 0)
    // Penalidade de posição: soma dos desvios quadráticos da contagem de cada
    // posição em relação à média por time (times com a mesma cara tática).
    let positionPenalty = 0
    for (let slot = 0; slot < POSITION_SLOTS; slot += 1) {
      const total = positions.reduce((sum, counts) => sum + counts[slot], 0)
      if (total === 0) continue
      const mean = total / teamCount
      for (let team = 0; team < teamCount; team += 1) {
        positionPenalty += (positions[team][slot] - mean) ** 2
      }
    }
    return [spread, variance, positionPenalty]
  }

  // Uma candidata: entra um por um, mais fortes primeiro (com ruído), sempre
  // para um dos times mais fracos com vaga (com ruído na escolha).
  function greedyCandidate(jitter: number, noise: number): number[] {
    const assignment = new Array<number>(pool.length).fill(0)
    const strengths = [...fixedStrength]
    const sizes = [...fixedSize]
    const positions = fixedPositions.map((counts) => [...counts])
    const order = pool
      .map((player, index) => ({ index, key: playerNivel(player) + Math.random() * jitter }))
      .sort((x, y) => y.key - x.key)
    for (const { index } of order) {
      const player = pool[index]
      const slot = positionSlot(player)
      let bestTeam = -1
      let bestCost = Infinity
      for (const team of shuffle(teamsIndexes(teamCount))) {
        if (sizes[team] >= options.capacities[team]) continue
        const cost =
          strengths[team] +
          playerNivel(player) +
          positions[team][slot] * 0.35 +
          Math.random() * noise
        if (cost < bestCost) {
          bestCost = cost
          bestTeam = team
        }
      }
      if (bestTeam === -1) bestTeam = 0 // sem vaga em lugar nenhum (não deve acontecer)
      assignment[index] = bestTeam
      strengths[bestTeam] += playerNivel(player)
      sizes[bestTeam] += 1
      positions[bestTeam][slot] += 1
    }
    return assignment
  }

  // Trocas locais: enquanto trocar dois jogadores de times diferentes melhorar
  // a divisão, aplica a melhor troca (sorteando entre as igualmente boas).
  function improveBySwaps(start: number[]): number[] {
    const assignment = [...start]
    let current = scoreOf(assignment)
    for (let round = 0; round < 60; round += 1) {
      let bestScore: BalanceScore | null = null
      const bestSwaps: [number, number][] = []
      for (let i = 0; i < pool.length; i += 1) {
        for (let j = i + 1; j < pool.length; j += 1) {
          if (assignment[i] === assignment[j]) continue
          // Trocar jogadores de mesmo nível e mesma posição não muda nada.
          if (
            playerNivel(pool[i]) === playerNivel(pool[j]) &&
            positionSlot(pool[i]) === positionSlot(pool[j])
          ) {
            continue
          }
          ;[assignment[i], assignment[j]] = [assignment[j], assignment[i]]
          const score = scoreOf(assignment)
          ;[assignment[i], assignment[j]] = [assignment[j], assignment[i]]
          if (compareScore(score, current) >= 0) continue
          if (!bestScore || compareScore(score, bestScore) < 0) {
            bestScore = score
            bestSwaps.length = 0
            bestSwaps.push([i, j])
          } else if (compareScore(score, bestScore) === 0) {
            bestSwaps.push([i, j])
          }
        }
      }
      if (!bestScore || bestSwaps.length === 0) break
      const [i, j] = bestSwaps[Math.floor(Math.random() * bestSwaps.length)]
      ;[assignment[i], assignment[j]] = [assignment[j], assignment[i]]
      current = bestScore
    }
    return assignment
  }

  const jitters = [0, 0.6, 1.2, 2, 3]
  const noises = [0, 0.4, 1, 2]
  const candidateCount = pool.length <= 12 ? 160 : pool.length <= 24 ? 240 : 320
  const candidates: { assignment: number[]; score: BalanceScore }[] = []
  for (let attempt = 0; attempt < candidateCount; attempt += 1) {
    const assignment = greedyCandidate(
      jitters[attempt % jitters.length],
      noises[attempt % noises.length],
    )
    candidates.push({ assignment, score: scoreOf(assignment) })
  }
  candidates.sort((x, y) => compareScore(x.score, y.score))

  // Melhora só as melhores candidatas (com assinaturas distintas) e sorteia
  // entre as que terminarem igualmente boas.
  const seen = new Set<string>()
  const finalists: { assignment: number[]; score: BalanceScore }[] = []
  for (const candidate of candidates) {
    if (finalists.length >= 14) break
    const signature = candidate.assignment.join(',')
    if (seen.has(signature)) continue
    seen.add(signature)
    const improved = improveBySwaps(candidate.assignment)
    finalists.push({ assignment: improved, score: scoreOf(improved) })
  }
  finalists.sort((x, y) => compareScore(x.score, y.score))
  const best = finalists[0]
  const equallyGood = finalists.filter((finalist) => compareScore(finalist.score, best.score) === 0)
  return equallyGood[Math.floor(Math.random() * equallyGood.length)].assignment
}

function teamsIndexes(teamCount: number): number[] {
  return Array.from({ length: teamCount }, (_, index) => index)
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
 * Monta os times de linha buscando a divisão mais equilibrada possível na
 * soma das estrelas (balanceTeamsByStars). Goleiros NÃO são de ninguém: ficam
 * fora dos times como coringas, revezando para quem está em quadra. Se a
 * formação escolhida (equipes x pessoas) não couber todo mundo, quem sobra
 * vira reserva — o sorteio testa combinações de reservas e fica com a divisão
 * mais equilibrada. `order` registra a revelação por posição.
 */
export function drawDraftTeams(
  selected: DraftCandidate[],
  teamCount: number,
  previous?: DraftTeam[],
  perTeam?: number,
): DraftDraw {
  const teams: DraftTeam[] = Array.from({ length: teamCount }, (_, index) => ({
    key: previous?.[index]?.key ?? uid(),
    name: previous?.[index]?.name ?? defaultTeamName(index),
    roster: [],
  }))

  const goalkeepers: DraftPlayer[] = selected
    .filter((player) => player.posicao === 'Goleiro')
    .map((player) => ({ id: player.id, name: player.name, posicao: player.posicao, nivel: playerNivel(player) }))
  const line = selected.filter((player) => player.posicao !== 'Goleiro')

  const capacityPerTeam =
    perTeam && perTeam > 0 ? perTeam : Math.ceil(line.length / Math.max(1, teamCount))
  const slots = Math.min(line.length, capacityPerTeam * teamCount)
  const reserveCount = line.length - slots
  // Times podem diferir de 1 quando a formação não fecha exata sem reservas.
  const baseSize = Math.floor(slots / teamCount)
  const extraTeams = new Set(shuffle(teams.map((_, index) => index)).slice(0, slots % teamCount))
  const capacity = teams.map((_, index) =>
    Math.min(capacityPerTeam, baseSize + (extraTeams.has(index) ? 1 : 0)),
  )

  function drawWith(pool: DraftCandidate[]) {
    const assignment = balanceTeamsByStars(pool, { capacities: capacity })
    const strengths = teams.map((_, team) =>
      pool.reduce((sum, player, index) => sum + (assignment[index] === team ? playerNivel(player) : 0), 0),
    )
    return { assignment, spread: Math.max(...strengths) - Math.min(...strengths) }
  }

  let pool = line
  let reserves: DraftPlayer[] = []
  if (reserveCount > 0) {
    let best: { pool: DraftCandidate[]; reserves: DraftCandidate[]; spread: number } | null = null
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const shuffled = shuffle(line)
      const candidateReserves = shuffled.slice(0, reserveCount)
      const candidatePool = shuffled.slice(reserveCount)
      const { spread } = drawWith(candidatePool)
      if (!best || spread < best.spread) {
        best = { pool: candidatePool, reserves: candidateReserves, spread }
        if (spread === 0) break
      }
    }
    pool = best!.pool
    reserves = best!.reserves.map((player) => ({
      id: player.id,
      name: player.name,
      posicao: player.posicao,
      nivel: playerNivel(player),
    }))
  }

  const { assignment } = drawWith(pool)
  const teamByPlayerId = new Map(pool.map((player, index) => [player.id, assignment[index]]))

  const groups: { posicao?: Posicao; players: DraftCandidate[] }[] = DRAW_POSITIONS.map((posicao) => ({
    posicao,
    players: shuffle(pool.filter((player) => player.posicao === posicao)),
  }))
  groups.push({
    players: shuffle(
      pool.filter((player) => !player.posicao || !DRAW_POSITIONS.includes(player.posicao)),
    ),
  })

  const order: DraftDrawPick[] = []
  for (const group of groups) {
    for (const player of group.players) {
      const teamIndex = teamByPlayerId.get(player.id) ?? 0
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

  return { teams, order, goalkeepers, reserves }
}
