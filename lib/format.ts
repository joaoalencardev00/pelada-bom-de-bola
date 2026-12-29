import { TIMER_TARGET_MS, type MatchTimer } from './types'

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const WEEKDAYS_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function displayName(player: { nome: string; apelido?: string }): string {
  return player.apelido?.trim() || player.nome.trim()
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

export function formatMatchDate(ts: number): string {
  const date = new Date(ts)
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]}`
}

export function formatLongDate(ts: number): string {
  const date = new Date(ts)
  return `${WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} de ${MONTHS_LONG[date.getMonth()]} de ${date.getFullYear()}`
}

export function formatShortDate(ts: number): string {
  const date = new Date(ts)
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${date.getFullYear()}`
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

export function currentElapsedMs(timer: MatchTimer, now: number = Date.now()): number {
  const running = timer.runningSince != null ? Math.max(0, now - timer.runningSince) : 0
  return timer.elapsedMs + running
}

export function currentMinute(timer: MatchTimer, now: number = Date.now()): number {
  return Math.max(1, Math.floor(currentElapsedMs(timer, now) / 60000) + 1)
}

export function timerTargetMs(timer: MatchTimer): number {
  return timer.targetMs && timer.targetMs > 0 ? timer.targetMs : TIMER_TARGET_MS
}

/** Tempo restante até o alvo; negativo = já passou (acréscimos). */
export function timerRemainingMs(timer: MatchTimer, now: number = Date.now()): number {
  return timerTargetMs(timer) - currentElapsedMs(timer, now)
}

/** Hora no formato da pelada: 19h, 19h30. */
export function formatTimeOfDay(ts: number): string {
  const date = new Date(ts)
  const minutes = date.getMinutes()
  return minutes === 0 ? `${date.getHours()}h` : `${date.getHours()}h${String(minutes).padStart(2, '0')}`
}

/**
 * Quando é a pelada agendada, em português: "hoje, quinta · 19h30",
 * "amanhã, sexta · 20h" ou "quinta, 2 de janeiro · 19h30".
 */
export function formatScheduleWhen(ts: number, now: number = Date.now()): string {
  const date = new Date(ts)
  const today = new Date(now)
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diffDays = Math.round((startOfDay(date) - startOfDay(today)) / 86400000)
  const weekday = WEEKDAYS_LONG[date.getDay()]
  const day =
    diffDays === 0
      ? `hoje, ${weekday}`
      : diffDays === 1
        ? `amanhã, ${weekday}`
        : diffDays === -1
          ? `ontem, ${weekday}`
          : `${weekday}, ${date.getDate()} de ${MONTHS_LONG[date.getMonth()]}`
  return `${day} · ${formatTimeOfDay(ts)}`
}
