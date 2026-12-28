'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ArrowRight, Check, UserPlus, UsersRound } from 'lucide-react'
import { PlayerFormSheet } from '@/components/roster/player-form-sheet'
import { EmptyState } from '@/components/ui/empty-state'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { displayName, plural } from '@/lib/format'
import { useStats } from '@/lib/store'
import { cn } from '@/lib/utils'
import { FlowHeader } from './flow-header'

export function SelectStep() {
  const router = useRouter()
  const { players, ongoing, confirmedIds, toggleSelected, buildTeams, addPlayer, isAdmin } = useStats()
  const [addOpen, setAddOpen] = useState(false)

  const roster = useMemo(
    () =>
      [...players].sort((a, b) =>
        displayName(a).localeCompare(displayName(b), 'pt-BR', { sensitivity: 'base' }),
      ),
    [players],
  )
  const selected = ongoing?.selectedIds ?? []
  const canContinue = selected.length >= 2

  return (
    <div className="pb-36">
      <FlowHeader step={1} onBack={() => router.push('/')} backLabel="Voltar ao início" />

      <h1 className="mt-3 text-[27px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance text-navy">
        Quem vai jogar hoje?
      </h1>
      <p className="mt-2 max-w-[42ch] text-[14.5px] leading-relaxed text-subtle">
        Toque em quem vai jogar. Se aparecer alguém novo, cadastre na hora.
        {confirmedIds.length > 0
          ? ' Quem confirmou presença já entrou selecionado.'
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
            const active = selected.includes(player.id)
            return (
              <li key={player.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleSelected(player.id)}
                  className={cn(
                    'flex h-13 w-full items-center gap-2.5 rounded-2xl px-3.5 text-left text-[14.5px] font-bold transition active:scale-[0.98]',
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
                  <span className="truncate">{displayName(player)}</span>
                </button>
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
        {!canContinue ? (
          <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
            Selecione pelo menos 2 jogadores para montar os times.
          </p>
        ) : null}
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
