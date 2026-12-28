export type TeamId = 'a' | 'b'

/**
 * Presença para a próxima pelada: confirmado, ausente (faltou, marcado pelo
 * admin na hora do jogo) ou pendente (sem resposta ainda).
 */
export type AttendanceStatus = 'confirmed' | 'absent' | 'pending'

/** Só confirmado/ausente são guardados; quem não está no mapa está pendente. */
export type AttendanceMarks = Record<string, Exclude<AttendanceStatus, 'pending'>>

export const POSICOES = ['Goleiro', 'Defensor', 'Meia', 'Atacante'] as const
export type Posicao = (typeof POSICOES)[number]

export const POSICAO_SIGLA: Record<Posicao, string> = {
  Goleiro: 'GOL',
  Defensor: 'DEF',
  Meia: 'MEI',
  Atacante: 'ATA',
}

export const NIVEL_MIN = 1
export const NIVEL_MAX = 5
export const NIVEL_PADRAO = 3

/** Nível de 1 a 5 usado no sorteio equilibrado; jogadores antigos sem o campo valem o padrão. */
export function playerNivel(player: { nivel?: number }): number {
  const nivel = Math.round(player.nivel ?? NIVEL_PADRAO)
  return Math.min(NIVEL_MAX, Math.max(NIVEL_MIN, nivel))
}

export interface Player {
  id: string
  nome: string
  apelido?: string
  posicao?: Posicao
  /** Nível de 1 a 5 para o sorteio equilibrado. Ausente em cadastros antigos (= padrão). */
  nivel?: number
  createdAt: number
}

export interface PlayerInput {
  nome: string
  apelido?: string
  posicao?: Posicao
  nivel?: number
}

export interface TeamPlayer {
  id: string
  name: string
}

export interface MatchTeam {
  id: TeamId
  name: string
  roster: TeamPlayer[]
}

export interface MatchEvent {
  id: string
  /** Time que marcou o gol (no gol contra, é o time beneficiado). */
  teamId: TeamId
  scorerId: string
  scorerName: string
  assistId: string | null
  assistName: string | null
  ownGoal: boolean
  minute: number
  createdAt: number
}

export interface MatchPeladaInfo {
  id: string
  name: string
  /** Número do jogo dentro da pelada. */
  number: number
}

export interface Match {
  id: string
  createdAt: number
  endedAt: number
  teams: [MatchTeam, MatchTeam]
  events: MatchEvent[]
  durationSeconds: number
  /** Presente quando a partida foi um dos jogos de uma pelada. */
  pelada?: MatchPeladaInfo
}

export interface PeladaTeam {
  id: string
  name: string
  roster: TeamPlayer[]
}

export interface PeladaGame {
  id: string
  /** Número do jogo na pelada, em ordem: 1, 2, 3... */
  number: number
  homeId: string
  awayId: string
  /** Id da partida encerrada no histórico. */
  matchId: string
}

export interface Pelada {
  id: string
  name: string
  createdAt: number
  teams: PeladaTeam[]
  /**
   * Jogos já disputados, na ordem em que aconteceram. A fila de quem entra em
   * campo é derivada destes resultados (regra "quem ganha fica").
   */
  games: PeladaGame[]
  /** Preenchido quando o organizador encerra a pelada; o líder vira campeão. */
  finishedAt: number | null
}

export interface MatchTimer {
  elapsedMs: number
  runningSince: number | null
}

export interface OngoingPelada {
  peladaId: string
  peladaName: string
  number: number
  homeId: string
  awayId: string
}

export interface OngoingMatch {
  id: string
  createdAt: number
  phase: 'setup' | 'live'
  setupStep: 'select' | 'teams'
  selectedIds: string[]
  teams: [MatchTeam, MatchTeam]
  events: MatchEvent[]
  startedAt: number | null
  timer: MatchTimer
  /** Preenchido quando o jogo em andamento pertence a uma pelada. */
  pelada: OngoingPelada | null
}
