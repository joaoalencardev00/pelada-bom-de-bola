'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, Shuffle } from 'lucide-react'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { StrengthSpread } from '@/components/ui/strength-spread'
import { plural } from '@/lib/format'
import { defaultTeamName, draftTeamStrength, type DraftDrawPick, type DraftPlayer, type DraftTeam } from '@/lib/pelada'
import { compareByPosition, POSICAO_SIGLA, type Posicao } from '@/lib/types'
import { cn } from '@/lib/utils'

const FIRST_PICK_MS = 520
const NEXT_PICK_MS = 340

const POSITION_GROUP: Record<Posicao, string> = {
  Goleiro: 'Goleiros',
  Defensor: 'Defensores',
  Meia: 'Meias',
  Atacante: 'Atacantes',
}

interface PeladaDrawStepProps {
  teams: DraftTeam[]
  order: DraftDrawPick[]
  goalkeepers?: DraftPlayer[]
  reserves?: DraftPlayer[]
  onRedraw: () => void
  onConfirm: () => void
}

export function PeladaDrawStep({ teams, order, goalkeepers = [], reserves = [], onRedraw, onConfirm }: PeladaDrawStepProps) {
  const total = order.length
  const [revealed, setRevealed] = useState(0)

  useEffect(() => {
    if (total === 0) {
      setRevealed(0)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRevealed(total)
      return
    }

    setRevealed(0)
    let count = 0
    let timer = 0
    const revealNext = () => {
      count += 1
      setRevealed(count)
      if (count < total) timer = window.setTimeout(revealNext, NEXT_PICK_MS)
    }
    timer = window.setTimeout(revealNext, FIRST_PICK_MS)
    return () => window.clearTimeout(timer)
  }, [order, total])

  const positionByPlayer = useMemo(
    () => new Map(order.map((pick, index) => [pick.playerId, index])),
    [order],
  )

  const fixedIds = useMemo(() => {
    const drawn = new Set(order.map((pick) => pick.playerId))
    const ids = new Set<string>()
    for (const team of teams) {
      for (const member of team.roster) {
        if (!drawn.has(member.id)) ids.add(member.id)
      }
    }
    return ids
  }, [teams, order])

  const shown = Math.min(revealed, total)
  const done = revealed >= total
  const current = shown > 0 ? order[shown - 1] : null
  const teamName = (index: number) => teams[index]?.name.trim() || defaultTeamName(index)
  const picksInTeam = (team: DraftTeam) =>
    team.roster.filter((member) => fixedIds.has(member.id) || (positionByPlayer.get(member.id) ?? Infinity) < shown)
      .length

  return (
    <div className="pb-40">
      <h1 className="mt-3 text-[27px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance text-navy">
        Sorteio dos jogadores
      </h1>
      <p className="mt-2 max-w-[48ch] text-[14.5px] leading-relaxed text-subtle">
        Goleiros não são de ninguém: ficam fora do sorteio como coringas, revezando para quem está em
        quadra. A revelação mostra as posições de linha em rodadas — defensores, meias, atacantes e quem
        está sem posição — buscando a menor diferença de estrelas entre os times.
      </p>

      <section
        aria-label="Sorteio em andamento"
        className="gradient-hero relative mt-5 overflow-hidden rounded-[26px] p-4 text-white shadow-soft sm:p-5"
      >
        <div className="flex items-center justify-between gap-3 text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/60">
          <span>
            {done
              ? 'Sorteio encerrado'
              : current
                ? current.posicao
                  ? `Sorteando ${POSITION_GROUP[current.posicao]}`
                  : 'Sorteando os demais'
                : fixedIds.size > 0
                  ? 'Embaralhando'
                  : 'Embaralhando'}
          </span>
          <span className="text-white/80 tabular-nums">
            {shown} de {total}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/12">
            <Shuffle className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            {current ? (
              <>
                <p
                  key={`${current.playerId}-${shown}`}
                  className="animate-rise truncate text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-white"
                >
                  {current.playerName}
                </p>
                <p className="mt-0.5 truncate text-[13px] font-semibold text-white/70">
                  {current.posicao
                    ? `${current.posicao} · ${teamName(current.teamIndex)}`
                    : `${done ? 'Último sorteado do' : 'Sorteado para o'} ${teamName(current.teamIndex)}`}
                </p>
              </>
            ) : (
              <p className="text-[15px] font-semibold leading-snug text-white/75">
                {done ? 'Times definidos. Goleiros coringas, sem time.' : 'Sorteando o primeiro nome…'}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
          <div
            className="h-full rounded-full bg-white transition-[width] duration-300 ease-out"
            style={{ width: `${total ? (shown / total) * 100 : 0}%` }}
          />
        </div>
      </section>

      <p className="sr-only" aria-live="polite">
        {current
          ? `${current.playerName}${current.posicao ? `, ${current.posicao.toLowerCase()},` : ''} sorteado para ${teamName(current.teamIndex)}`
          : ''}
      </p>

      <div className="mt-4 flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.16em] text-subtle">
        <span>{plural(total, 'jogador sorteado', 'jogadores sorteados')}</span>
        <span>{plural(teams.length, 'time', 'times')}</span>
      </div>

      {done ? <StrengthSpread className="mt-3" rosters={teams.map((team) => team.roster)} /> : null}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {teams.map((team, index) => {
          const isA = index % 2 === 0
          const label = teamName(index)
          const filled = picksInTeam(team)
          return (
            <section
              key={team.key}
              aria-label={`${label} — jogadores sorteados`}
              className="overflow-hidden rounded-[26px] bg-card shadow-card"
            >
              <header
                className={cn(
                  'flex items-center justify-between gap-2 px-4 py-3 sm:px-5',
                  isA ? 'gradient-team-a' : 'gradient-team-b',
                )}
              >
                <span className="truncate text-[15px] font-extrabold text-white">{label}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {done ? (
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                      Força {draftTeamStrength(team.roster)}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {filled}/{team.roster.length}
                  </span>
                </span>
              </header>
              <ol className="divide-y divide-border">
                {(done
                  ? [...team.roster].sort((a, b) => compareByPosition(a, b, a.name, b.name))
                  : team.roster
                ).map((member) => {
                  const position = positionByPlayer.get(member.id) ?? Infinity
                  const isFixed = fixedIds.has(member.id)
                  const isRevealed = isFixed || position < shown
                  const isLatest = !isFixed && position === shown - 1
                  return (
                    <li key={member.id} className="flex h-11 items-center px-4 sm:px-5">
                      {isRevealed ? (
                        <span className={cn('flex min-w-0 flex-1 items-center gap-2', isLatest && 'animate-pop')}>
                          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-sky text-brand">
                            <Check className="size-3" aria-hidden="true" />
                          </span>
                          <span className="truncate text-[14px] font-semibold text-ink">{member.name}</span>

                          {member.posicao ? (
                            <span
                              className={cn(
                                'shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-subtle',
                                !isFixed && 'ml-auto',
                              )}
                            >
                              {POSICAO_SIGLA[member.posicao]}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <>
                          <span className="size-5 shrink-0 rounded-full border border-dashed border-subtle/40" aria-hidden="true" />
                          <span className="ml-2 h-2 w-24 rounded-full bg-border" aria-hidden="true" />
                          <span className="sr-only">Vaga em aberto</span>
                        </>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          )
        })}
      </div>

      {goalkeepers.length > 0 || reserves.length > 0 ? (
        <section aria-label="Goleiros coringas e reservas" className="mt-3 rounded-[24px] bg-card p-4 shadow-card sm:p-5">
          {goalkeepers.length > 0 ? (
            <p className="text-[13.5px] leading-snug text-subtle">
              <span className="font-extrabold text-navy">Goleiros coringas (de ninguém):</span>{' '}
              {goalkeepers.map((gk) => gk.name).join(', ')} — revezam para os dois lados.
            </p>
          ) : null}
          {reserves.length > 0 ? (
            <p className="mt-2 text-[13.5px] leading-snug text-subtle">
              <span className="font-extrabold text-navy">Reservas de fora:</span>{' '}
              {reserves.map((player) => player.name).join(', ')}
            </p>
          ) : null}
        </section>
      ) : null}

      <StickyFooter>
        {done ? (
          <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
            No próximo passo você renomeia os times e troca jogadores de lado.
          </p>
        ) : (
          <button
            type="button"
            onClick={() => setRevealed(total)}
            className="mx-auto mb-2 block rounded-lg px-2 py-1 text-[12.5px] font-bold text-brand transition hover:brightness-110 active:scale-95"
          >
            Mostrar resultado sem animação
          </button>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRedraw}
            className="inline-flex h-14 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-card px-4 text-[14px] font-bold text-navy shadow-card ring-1 ring-border/60 transition hover:bg-sky active:scale-[0.99]"
          >
            <Shuffle className="size-4" aria-hidden="true" />
            Sortear de novo
          </button>
          <button
            type="button"
            disabled={!done}
            onClick={onConfirm}
            className="gradient-primary flex h-14 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-[15px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
          >
            Revisar times
            <ArrowRight className="size-[18px]" aria-hidden="true" />
          </button>
        </div>
      </StickyFooter>
    </div>
  )
}
