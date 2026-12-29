import type { AdminRecord, AdminSession } from './admin'
import type { AttendanceMarks, Match, OngoingMatch, PaymentMarks, Pelada, Player, ScheduledPelada } from './types'

const PREFIX = 'pelada-bom-de-bola.v1'
const LEGACY_PREFIX = 'marcolada-stats.v1'

export const STORAGE_KEYS = {
  players: `${PREFIX}.players`,
  matches: `${PREFIX}.matches`,
  ongoing: `${PREFIX}.ongoing`,
  peladas: `${PREFIX}.peladas`,
  schedules: `${PREFIX}.schedules`,
  attendance: `${PREFIX}.attendance`,
  payments: `${PREFIX}.payments`,
  admin: `${PREFIX}.admin`,
  adminSession: `${PREFIX}.adminSession`,
  starAdjustments: `${PREFIX}.starAdjustments`,
  /** Controle da sincronização com o Supabase (ids conhecidos e alterações pendentes). */
  syncMeta: `${PREFIX}.syncMeta`,
} as const

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage cheio ou bloqueado: o app continua funcionando em memória.
  }
}

export function removeKey(key: string) {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // ignora
  }
}

interface LegacyMatch extends Omit<Match, 'pelada'> {
  championship?: { id: string; name: string; round: number }
}

interface LegacyPelada {
  id: string
  name: string
  createdAt: number
  teams: Pelada['teams']
  games: { id: string; round: number; homeId: string; awayId: string; matchId: string | null }[]
  finishedAt: number | null
}

/** Dados salvos antes da mudança de nome e do "quem ganha fica" continuam valendo. */
function migrateLegacyData() {
  const players = read<Player[]>(`${LEGACY_PREFIX}.players`)
  if (players && !read(STORAGE_KEYS.players)) writeJSON(STORAGE_KEYS.players, players)

  const legacyMatches = read<LegacyMatch[]>(`${LEGACY_PREFIX}.matches`)
  if (legacyMatches && !read(STORAGE_KEYS.matches)) {
    const matches: Match[] = legacyMatches.map(({ championship, ...match }) =>
      championship
        ? { ...match, pelada: { id: championship.id, name: championship.name, number: championship.round } }
        : match,
    )
    writeJSON(STORAGE_KEYS.matches, matches)
  }

  // Jogo ao vivo de uma pelada antiga não guarda os ids dos times da pelada, então entra como partida avulsa.
  const ongoing = read<OngoingMatch>(`${LEGACY_PREFIX}.ongoing`)
  if (ongoing && !read(STORAGE_KEYS.ongoing)) writeJSON(STORAGE_KEYS.ongoing, { ...ongoing, pelada: null })

  const legacyPeladas = read<LegacyPelada[]>(`${LEGACY_PREFIX}.championships`)
  if (legacyPeladas && !read(STORAGE_KEYS.peladas)) {
    // O formato antigo tinha agenda fixa de jogos: ficam só os resultados disputados e a pelada encerra.
    const peladas: Pelada[] = legacyPeladas.map((pelada) => ({
      id: pelada.id,
      name: pelada.name,
      createdAt: pelada.createdAt,
      teams: pelada.teams,
      games: pelada.games
        .filter((game): game is typeof game & { matchId: string } => game.matchId != null)
        .map((game) => ({
          id: game.id,
          number: game.round,
          homeId: game.homeId,
          awayId: game.awayId,
          matchId: game.matchId,
        })),
      finishedAt: pelada.finishedAt ?? Date.now(),
    }))
    writeJSON(STORAGE_KEYS.peladas, peladas)
  }
}

export interface StoredSnapshot {
  players: Player[]
  matches: Match[]
  ongoing: OngoingMatch | null
  peladas: Pelada[]
  /** Peladas agendadas, da mais próxima para a mais distante. */
  schedules: ScheduledPelada[]
  /** Presença da próxima pelada: confirmado/ausente por jogador (ausente do mapa = pendente). */
  attendance: AttendanceMarks
  /** Conferência de pagamento: só quem pagou entra no mapa. */
  payments: PaymentMarks
  /** Registro do admin local (salt + hash da senha), se já foi criado. */
  admin: AdminRecord | null
  /** Sessão de admin aberta neste aparelho, se houver e não tiver expirado. */
  adminSession: AdminSession | null
  /** Quando o ajuste de estrelas de cada partida/pelada foi aplicado (id -> timestamp). */
  starAdjustments: Record<string, number>
}

export function loadSnapshot(): StoredSnapshot {
  migrateLegacyData()
  const ongoing = read<OngoingMatch>(STORAGE_KEYS.ongoing)
  return {
    players: read<Player[]>(STORAGE_KEYS.players) ?? [],
    matches: read<Match[]>(STORAGE_KEYS.matches) ?? [],
    ongoing: ongoing ? { ...ongoing, pelada: ongoing.pelada ?? null } : null,
    peladas: read<Pelada[]>(STORAGE_KEYS.peladas) ?? [],
    schedules: (read<ScheduledPelada[]>(STORAGE_KEYS.schedules) ?? []).sort((a, b) => a.startsAt - b.startsAt),
    attendance: readAttendance(),
    payments: readPayments(),
    admin: read<AdminRecord>(STORAGE_KEYS.admin),
    adminSession: read<AdminSession>(STORAGE_KEYS.adminSession),
    starAdjustments: read<Record<string, number>>(STORAGE_KEYS.starAdjustments) ?? {},
  }
}

/**
 * Lê a presença salva. Formato antigo era uma lista de ids confirmados;
 * o novo é um mapa id -> 'confirmed' | 'absent'. Os dois continuam valendo.
 */
function readAttendance(): AttendanceMarks {
  const raw = read<unknown>(STORAGE_KEYS.attendance)
  if (Array.isArray(raw)) {
    return Object.fromEntries(
      raw.filter((id): id is string => typeof id === 'string').map((id) => [id, 'confirmed' as const]),
    )
  }
  if (raw && typeof raw === 'object') {
    const marks: AttendanceMarks = {}
    for (const [id, status] of Object.entries(raw as Record<string, unknown>)) {
      if (status === 'confirmed' || status === 'absent') marks[id] = status
    }
    return marks
  }
  return {}
}

/** Lê a conferência de pagamento salva (mapa id -> true; resto é ignorado). */
function readPayments(): PaymentMarks {
  const raw = read<unknown>(STORAGE_KEYS.payments)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const marks: PaymentMarks = {}
  for (const [id, paid] of Object.entries(raw as Record<string, unknown>)) {
    if (paid === true) marks[id] = true
  }
  return marks
}
