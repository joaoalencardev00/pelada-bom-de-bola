'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ArrowRight, Check, UserCheck, UserPlus, UserX, UsersRound } from 'lucide-react'
import { PlayerFormSheet } from '@/components/roster/player-form-sheet'
import { EmptyState } from '@/components/ui/empty-state'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { displayName, plural } from '@/lib/format'
import { MIN_LINE_PER_TEAM, MIN_LINE_PLAYERS } from '@/lib/pelada'
import { useStats } from '@/lib/store'
import { compareByPosition } from '@/lib/types'
import { cn } from '@/lib/utils'
import { FlowHeader } from './flow-header'

export function SelectStep() {
  const router = useRouter()
  const { players, ongoing, confirmedIds, absentIds, setAttendance, toggleSelected, buildTeams, addPlayer, isAdmin } =
    useStats()
  const [addOpen, setAddOpen] = useState(false)

  const roster = useMemo(
    () =>
      [...players].sort((a, b) => compareByPosition(a, b, displayName(a), displayName(b))),
    [players],
  )
  const selected = ongoing?.selectedIds ?? []
  const selectedPlayers = players.filter((player) => selected.includes(player.id))
  const lineCount = selectedPlayers.filter((player) => player.posicao !== 'Goleiro').length
  const goalkeeperCount = selectedPlayers.length - lineCount
  const canContinue = lineCount >= MIN_LINE_PLAYERS
  const missingLinePlayers = Math.max(0, MIN_LINE_PLAYERS - lineCount)

  return (
    <div className="pb-36">
      <FlowHeader step={1} onBack={() => router.push('/')} backLabel="Voltar ao início" />

      <h1 className="mt-3 text-[27px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance text-navy">
        Quem vai jogar hoje?
      </h1>
      <p className="mt-2 max-w-[42ch] text-[14.5px] leading-relaxed text-subtle">
        Toque em quem vai jogar. Se aparecer alguém novo, cadastre na hora.
        {confirmedIds.length > 0 ? ' Quem confirmou presença já entrou selecionado.' : ''}
        {absentIds.length > 0
          ? ' Quem está marcado como ausente não entra no sorteio; se chegar, toque em “Chegou”.'
          : ''}
      </p>

      <div className="mt-6 flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-subtle">Jogadores</span>
        <span
          aria-live="polite"
          className={cn(
            'rounded-full px-3 py-1.5 text-[12px] font-bold tabular-nums transition-colors',
            selected.length > 0 ? 'bg-sky text-brand' : 'bg-muted text-subtle',
          )}
        >
          {plural(selected.length, 'selecionado', 'selecionados')}
        </span>
      </div>

      {roster.length === 0 ? (
        <div className="mt-3 rounded-[28px] bg-card shadow-card">
          <EmptyState
            icon={<UsersRound className="size-6" strokeWidth={1.9} />}
            title="Elenco vazio"
            description="Cadastre o primeiro jogador para montar os times da partida."
          />
        </div>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {roster.map((player) => {
            const isAbsent = absentIds.includes(player.id)
            const active = !isAbsent && selected.includes(player.id)
            const name = displayName(player)
            if (isAbsent) {
              return (
                <li
                  key={player.id}
                  className="rounded-2xl bg-red-50 p-2 opacity-80 shadow-card ring-1 ring-red-200"
                >
                  <p className="flex min-h-9 items-center gap-2 px-1.5 text-[14px] font-bold text-ink">
                    <UserX className="size-4 shrink-0 text-red-700" aria-hidden="true" />
                    <span className="truncate line-through decoration-red-400 decoration-2">{name}</span>
                    <span className="ml-auto shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
                      ausente
                    </span>
                  </p>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAttendance(player.id, 'confirmed')
                        toggleSelected(player.id)
                      }}
                      aria-label={`${name} chegou: tirar de ausente e selecionar`}
                      className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand text-[12.5px] font-bold text-white transition hover:brightness-110 active:scale-95"
                    >
                      <UserCheck className="size-4" aria-hidden="true" />
                      Chegou
                    </button>
                  ) : null}
                </li>
              )
            }
            return (
              <li key={player.id} className="relative">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleSelected(player.id)}
                  className={cn(
                    'flex h-13 w-full items-center gap-2.5 rounded-2xl px-3.5 text-left text-[14.5px] font-bold transition active:scale-[0.98]',
                          isAdmin && 'pr-13',
                    active
                      ? 'gradient-primary text-white shadow-card'
                      : 'bg-card text-ink shadow-card ring-1 ring-border/70 hover:bg-sky/60',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
                      active ? 'border-white bg-white text-brand' : 'border-border text-transparent',
                    )}
                    aria-hidden="true"
                  >
                    <Check className="size-3" strokeWidth={3.5} />
                  </span>
                  <span className="truncate">{name}</span>
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    aria-label={`Marcar ${name} como ausente: faltou`}
                    title="Faltou"
                    onClick={() => setAttendance(player.id, 'absent')}
                    className={cn(
                      'absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full transition active:scale-90',
                      active ? 'bg-white/15 text-white' : 'bg-red-50 text-red-700 ring-1 ring-red-200',
                    )}
                  >
                    <UserX className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={() => {
          if (!isAdmin) {
            router.push('/admin?voltar=/nova')
            return
          }
          setAddOpen(true)
        }}
        className="mt-3 flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/30 text-[14px] font-bold text-brand transition hover:border-brand/60 hover:bg-sky/50 active:scale-[0.99]"
      >
        <UserPlus className="size-[18px]" aria-hidden="true" />
        {isAdmin ? 'Adicionar novo jogador' : 'Adicionar novo jogador (só admin)'}
      </button>

      <StickyFooter>
        <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
          {canContinue
            ? `${lineCount} de linha = 2 times de ${Math.floor(lineCount / 2)} + goleiro${lineCount % 2 ? ' e 1 a mais em um deles' : ''}${goalkeeperCount ? ` · ${goalkeeperCount} ${goalkeeperCount === 1 ? 'goleiro coringa' : 'goleiros coringas'}, de ninguém` : ''}`
            : `Faltam ${plural(missingLinePlayers, 'jogador de linha', 'jogadores de linha')} para fechar 2 times de ${MIN_LINE_PER_TEAM} + goleiro (goleiros não entram na conta).`}
        </p>
        <button
          type="button"
          disabled={!canContinue}
          onClick={buildTeams}
          className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
        >
          Montar times
          <ArrowRight className="size-[18px]" aria-hidden="true" />
        </button>
      </StickyFooter>

      <PlayerFormSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={(input) => {
          const created = addPlayer(input)
          toggleSelected(created.id)
          setAddOpen(false)
        }}
      />
    </div>
  )
}
