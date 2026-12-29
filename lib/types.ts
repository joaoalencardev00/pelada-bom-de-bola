export type TeamId = 'a' | 'b'

/**
 * Presença para a próxima pelada: confirmado, ausente (faltou, marcado pelo
 * admin na hora do jogo) ou pendente (sem resposta ainda).
 */
export type AttendanceStatus = 'confirmed' | 'absent' | 'pending'

/** Só confirmado/ausente são guardados; quem não está no mapa está pendente. */
export type AttendanceMarks = Record<string, Exclude<AttendanceStatus, 'pending'>>

/**
 * Conferência de pagamento da próxima pelada: só quem pagou entra no mapa
 * (id -> true). É marcação do admin, separada da presença: quem pagou e
 * faltou continua marcado como pago.
 */
export type PaymentMarks = Record<string, true>

export const POSICOES = ['Goleiro', 'Defensor', 'Meia', 'Atacante'] as const
export type Posicao = (typeof POSICOES)[number]

export const POSICAO_SIGLA: Record<Posicao, string> = {
  Goleiro: 'GOL',
  Defensor: 'DEF',
  Meia: 'MEI',
  Atacante: 'ATA',
}

/**
 * Ordem natural do campo para listar elencos: goleiro, defesa, meio, ataque.
 * Posição vazia ou desconhecida vai para o fim, sem sumir ninguém.
 */
export const POSICAO_ORDEM: Record<string, number> = {
  Goleiro: 0,
  Defensor: 1,
  Zagueiro: 1,
  Lateral: 1,
  Meia: 2,
  'Meio-campo': 2,
  Volante: 2,
  Atacante: 3,
  Ponta: 3,
  Centroavante: 3,
}

export function posicaoOrdem(posicao?: string | null): number {
  return posicao ? (POSICAO_ORDEM[posicao] ?? 4) : 4
}

/**
 * Compara dois jogadores por posição e, dentro da mesma posição, pelo nome
 * exibido em ordem alfabética. Só ordenação de exibição; não altera dados.
 */
export function compareByPosition(
  a: { posicao?: string | null },
  b: { posicao?: string | null },
  nameA: string,
  nameB: string,
): number {
  const byPosition = posicaoOrdem(a.posicao) - posicaoOrdem(b.posicao)
  return byPosition !== 0
    ? byPosition
    : nameA.localeCompare(nameB, 'pt-BR', { sensitivity: 'base' })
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

export interface PenaltyKick {
  id: string
  teamId: TeamId
  scored: boolean
  playerId?: string | null
  playerName?: string | null
  createdAt: number
}

export type MatchDecidedBy = 'goals' | 'time' | 'penalties' | 'manual'

/** Meta de gols do modo pelada: quem fizer 2 primeiro ganha e fica. */
export const PELADA_GOAL_TARGET = 2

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
  /** Cobranças de pênaltis quando o jogo da pelada empatou no tempo. Não contam como gol. */
  penalties?: PenaltyKick[]
  /** Como o jogo foi decidido (2 gols, tempo, pênaltis ou encerramento manual). */
  decidedBy?: MatchDecidedBy
  /** Goleiros coringas que estavam disponíveis no jogo. */
  goalkeepers?: TeamPlayer[]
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
  /** Data/hora para a qual a pelada foi agendada, quando nasceu de um agendamento. */
  scheduledFor?: number
  /** Local/quadra do agendamento, quando informado. */
  location?: string
  teams: PeladaTeam[]
  /** Goleiros coringas: não são de nenhum time, revezam para quem está em quadra. */
  goalkeepers?: TeamPlayer[]
  /** Formação escolhida na montagem (equipes x pessoas de linha por equipe). */
  formation?: { teams: number; perTeam: number; reserves: number }
  /**
   * Jogos já disputados, na ordem em que aconteceram. A fila de quem entra em
   * campo é derivada destes resultados (regra "quem ganha fica").
   */
  games: PeladaGame[]
  /** Preenchido quando o organizador encerra a pelada; o líder vira campeão. */
  finishedAt: number | null
}

export const TIMER_TARGET_MS = 10 * 60 * 1000

export interface MatchTimer {
  /** Tempo já acumulado antes do trecho atual (ms). */
  elapsedMs: number
  /**
   * Marco de quando o trecho atual começou, em ms epoch do relógio do
   * servidor (corrigido pelo desvio do aparelho). null = pausado.
   */
  runningSince: number | null
  /** Duração alvo da partida (padrão 10 minutos). Ausente em dados antigos. */
  targetMs?: number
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
  /** Cobranças de pênaltis em andamento (empate no tempo, modo pelada). */
  penalties?: PenaltyKick[]
  /** Goleiros coringas do jogo: jogam para os dois lados, sem pertencer a time. */
  goalkeepers?: TeamPlayer[]
  startedAt: number | null
  timer: MatchTimer
  /** Última alteração do jogo ao vivo (ms epoch), para sincronizar entre aparelhos. */
  updatedAt?: number
  /** Preenchido quando o jogo em andamento pertence a uma pelada. */
  pelada: OngoingPelada | null
}

/**
 * Pelada agendada: data, hora e local definidos pelo admin antes do dia.
 * A presença e o pagamento atuais valem para o agendamento mais próximo;
 * no dia, o admin começa a pelada a partir dele e o agendamento é consumido.
 */
export interface ScheduledPelada {
  id: string
  name: string
  /** Início marcado (ms epoch, relógio local de quem agendou). */
  startsAt: number
  location?: string
  notes?: string
  createdAt: number
}

export interface ScheduledPeladaInput {
  name: string
  startsAt: number
  location?: string
  notes?: string
}
