'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CalendarClock, CalendarPlus, MapPin, MessageCircle, Pencil, Play, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Modal } from '@/components/ui/modal'
import { SectionLabel } from '@/components/ui/section-label'
import { formatScheduleWhen, plural } from '@/lib/format'
import { useStats } from '@/lib/store'
import type { ScheduledPelada } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Texto pronto do agendamento para mandar no WhatsApp, com o link de presença. */
export function scheduleShareText(schedule: ScheduledPelada): string {
  const url = typeof window !== 'undefined' ? `${window.location.origin}/presenca` : '/presenca'
  const lines = [
    `⚽ ${schedule.name} marcada: ${formatScheduleWhen(schedule.startsAt)}`,
    ...(schedule.location ? [`📍 ${schedule.location}`] : []),
    ...(schedule.notes ? [schedule.notes] : []),
    `Confirma presença tocando no seu nome: ${url}`,
  ]
  return lines.join('\n')
}

function toDateInputValue(ts: number): string {
  const date = new Date(ts)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function toTimeInputValue(ts: number): string {
  const date = new Date(ts)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Sugestão inicial: próximo sábado às 9h (ou hoje, se ainda der tempo). */
function defaultStartsAt(): number {
  const now = new Date()
  const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19, 30)
  if (candidate.getTime() <= now.getTime()) candidate.setDate(candidate.getDate() + 1)
  return candidate.getTime()
}

interface ScheduleFormProps {
  open: boolean
  /** Agendamento em edição; null = novo. */
  editing: ScheduledPelada | null
  onClose: () => void
}

function ScheduleForm({ open, editing, onClose }: ScheduleFormProps) {
  const { addSchedule, updateSchedule } = useStats()
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [location, setLocation] = useState('')
  const [notes, setNotes] = useState('')
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  // Recarrega os campos cada vez que o formulário abre (novo ou edição).
  const formKey = open ? (editing?.id ?? 'novo') : null
  if (open && loadedFor !== formKey) {
    const startsAt = editing?.startsAt ?? defaultStartsAt()
    setLoadedFor(formKey)
    setName(editing?.name ?? '')
    setDate(toDateInputValue(startsAt))
    setTime(toTimeInputValue(startsAt))
    setLocation(editing?.location ?? '')
    setNotes(editing?.notes ?? '')
  }
  if (!open && loadedFor !== null) setLoadedFor(null)

  const startsAt = date && time ? new Date(`${date}T${time}`).getTime() : NaN
  const canSave = name.trim().length > 0 && Number.isFinite(startsAt)

  function handleSave() {
    if (!canSave) return
    const input = { name: name.trim(), startsAt, location, notes }
    if (editing) updateSchedule(editing.id, input)
    else addSchedule(input)
    onClose()
  }

  const inputClass =
    'h-13 w-full rounded-2xl bg-card px-4 text-[16px] font-bold text-navy shadow-card ring-1 ring-border outline-none transition placeholder:font-semibold placeholder:text-subtle/60 focus:ring-2 focus:ring-brand'
  const labelClass = 'block text-[11px] font-bold uppercase tracking-[0.18em] text-subtle'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar agendamento' : 'Agendar pelada'}
      description="A galera confirma presença e pagamento para esse dia. No dia, você começa a pelada a partir do agendamento."
    >
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="schedule-name" className={labelClass}>
            Nome da pelada
          </label>
          <input
            id="schedule-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            autoComplete="off"
            placeholder="Ex.: Pelada de quinta"
            className={cn(inputClass, 'mt-2')}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="schedule-date" className={labelClass}>
              Data
            </label>
            <input
              id="schedule-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={cn(inputClass, 'mt-2')}
            />
          </div>
          <div>
            <label htmlFor="schedule-time" className={labelClass}>
              Hora de início
            </label>
            <input
              id="schedule-time"
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className={cn(inputClass, 'mt-2')}
            />
          </div>
        </div>
        <div>
          <label htmlFor="schedule-location" className={labelClass}>
            Local / quadra (opcional)
          </label>
          <input
            id="schedule-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            maxLength={60}
            autoComplete="off"
            placeholder="Ex.: Quadra do bairro, society 2"
            className={cn(inputClass, 'mt-2')}
          />
        </div>
        <div>
          <label htmlFor="schedule-notes" className={labelClass}>
            Observação (opcional)
          </label>
          <input
            id="schedule-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={120}
            autoComplete="off"
            placeholder="Ex.: Levar colete e R$ 15 da quadra"
            className={cn(inputClass, 'mt-2')}
          />
        </div>
        {canSave ? (
          <p className="text-[13px] font-semibold text-subtle" aria-live="polite">
            Fica marcada para {formatScheduleWhen(startsAt)}
            {location.trim() ? `, em ${location.trim()}` : ''}.
          </p>
        ) : null}
        <button
          type="button"
          disabled={!canSave}
          onClick={handleSave}
          className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
        >
          <CalendarClock className="size-[18px]" aria-hidden="true" />
          {editing ? 'Salvar agendamento' : 'Agendar pelada'}
        </button>
      </div>
    </Modal>
  )
}

interface ScheduleCardProps {
  schedule: ScheduledPelada
  /** true = é a próxima pelada, para a qual a presença está valendo. */
  isNext: boolean
  onEdit: (schedule: ScheduledPelada) => void
  onCancel: (schedule: ScheduledPelada) => void
}

function ScheduleCard({ schedule, isNext, onEdit, onCancel }: ScheduleCardProps) {
  const { isAdmin, confirmedIds, players } = useStats()
  const confirmedCount = players.filter((player) => confirmedIds.includes(player.id)).length
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(scheduleShareText(schedule))}`

  return (
    <section
      aria-label={`Pelada agendada: ${schedule.name}`}
      className="rounded-[24px] bg-sky/50 p-4 ring-1 ring-brand/20 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-white">
          <CalendarClock className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand">
            {isNext ? 'Próxima pelada' : 'Pelada agendada'}
          </span>
          <span className="mt-0.5 block truncate text-[17px] font-extrabold leading-tight text-navy">
            {schedule.name}
          </span>
          <span className="mt-0.5 block text-[13.5px] font-bold capitalize text-ink">
            {formatScheduleWhen(schedule.startsAt)}
          </span>
          {schedule.location ? (
            <span className="mt-0.5 flex items-center gap-1 text-[12.5px] font-medium text-subtle">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              {schedule.location}
            </span>
          ) : null}
          {schedule.notes ? (
            <span className="mt-0.5 block text-[12.5px] font-medium text-subtle">{schedule.notes}</span>
          ) : null}
          {isNext ? (
            <span className="mt-1 block text-[12.5px] font-semibold text-subtle">
              {confirmedCount > 0
                ? `${plural(confirmedCount, 'confirmado', 'confirmados')} até agora na lista de presença.`
                : 'Ninguém confirmou ainda na lista de presença.'}
            </span>
          ) : null}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {isAdmin ? (
          <Link
            href={`/peladas/novo?agendamento=${schedule.id}`}
            className="gradient-primary inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-[14px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
          >
            <Play className="size-4" fill="currentColor" aria-hidden="true" />
            Começar esta pelada
          </Link>
        ) : (
          <Link
            href="/presenca"
            className="gradient-primary inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-[14px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
          >
            Confirmar presença
          </Link>
        )}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Mandar o agendamento de ${schedule.name} no WhatsApp`}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-card px-4 text-[13.5px] font-bold text-brand shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          WhatsApp
        </a>
        {isAdmin ? (
          <>
            <button
              type="button"
              onClick={() => onEdit(schedule)}
              aria-label={`Editar agendamento de ${schedule.name}`}
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-card px-3.5 text-[13.5px] font-bold text-subtle shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
            >
              <Pencil className="size-4" aria-hidden="true" />
              Editar
            </button>
            <button
              type="button"
              onClick={() => onCancel(schedule)}
              aria-label={`Cancelar agendamento de ${schedule.name}`}
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-card px-3.5 text-[13.5px] font-bold text-red-700 shadow-card ring-1 ring-red-200 transition hover:bg-red-50 active:scale-[0.99]"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Cancelar
            </button>
          </>
        ) : null}
      </div>
    </section>
  )
}

interface ScheduleSectionProps {
  /** home = só a próxima em destaque; lista = todos os agendamentos. */
  variant: 'home' | 'lista'
}

/**
 * Agendamentos de pelada: próxima em destaque, próximos em ordem de data,
 * botão de agendar para o admin. Visitante vê e confirma presença.
 */
export function ScheduleSection({ variant }: ScheduleSectionProps) {
  const { hydrated, schedules, isAdmin, deleteSchedule } = useStats()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ScheduledPelada | null>(null)
  const [cancelling, setCancelling] = useState<ScheduledPelada | null>(null)

  if (!hydrated) return null
  const visible = variant === 'home' ? schedules.slice(0, 1) : schedules
  if (visible.length === 0 && !isAdmin) return null
  if (visible.length === 0 && variant === 'home') return null

  return (
    <section aria-label="Peladas agendadas" className={variant === 'lista' ? 'mb-7' : 'mt-7'}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <SectionLabel>{variant === 'home' ? 'Próxima pelada' : 'Agendadas'}</SectionLabel>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-brand underline-offset-4 transition hover:underline"
          >
            <CalendarPlus className="size-4" aria-hidden="true" />
            Agendar pelada
          </button>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-[24px] bg-card p-4 text-[13.5px] font-medium text-subtle shadow-card">
          Nenhuma pelada agendada. Agende a próxima com data, hora e local para a galera confirmar presença
          sabendo o dia.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((schedule, index) => (
            <ScheduleCard
              key={schedule.id}
              schedule={schedule}
              isNext={index === 0}
              onEdit={(item) => {
                setEditing(item)
                setFormOpen(true)
              }}
              onCancel={setCancelling}
            />
          ))}
        </div>
      )}

      <ScheduleForm open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={cancelling != null}
        title="Cancelar este agendamento?"
        description={
          cancelling
            ? `${cancelling.name}, ${formatScheduleWhen(cancelling.startsAt)}. A lista de presença continua como está.`
            : undefined
        }
        confirmLabel="Cancelar agendamento"
        cancelLabel="Manter agendamento"
        destructive
        onClose={() => setCancelling(null)}
        onConfirm={() => {
          if (cancelling) deleteSchedule(cancelling.id)
          setCancelling(null)
        }}
      />
    </section>
  )
}
