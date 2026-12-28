'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ChevronLeft, Flag, Minus, Pause, Play, Repeat, Timer, Undo2, Volleyball } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Modal } from '@/components/ui/modal'
import { SectionLabel } from '@/components/ui/section-label'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { currentElapsedMs, currentMinute, formatClock, formatShortDate, initials } from '@/lib/format'
import { eventScore, getTeam, otherTeamId, teamLabel } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { useNow } from '@/lib/use-now'
import type { TeamId, TeamPlayer } from '@/lib/types'
import { cn } from '@/lib/utils'
import { EventRow } from './event-row'
import { FlowHeader } from './flow-header'

export function LiveStep() {
  const router = useRouter()
  const { ongoing, peladas, undoEvent, pauseTimer, resumeTimer, finishMatch } = useStats()
  const running = ongoing?.timer.runningSince != null
  const now = useNow(Boolean(running))
  const [goalTeam, setGoalTeam] = useState<TeamId | null>(null)
  const [confirmFinish, setConfirmFinish] = useState(false)

  if (!ongoing) return null

  const [teamA, teamB] = ongoing.teams
  const score = eventScore(ongoing.events)
  const elapsed = currentElapsedMs(ongoing.timer, now)
  const timeline = [...ongoing.events].reverse()
  const pelada =
    ongoing.pelada && peladas.some((item) => item.id === ongoing.pelada!.peladaId) ? ongoing.pelada : null

  return (
    <div className="pb-36">
      <FlowHeader
        step={3}
        context={
          pelada ? { eyebrow: `Pelada · Jogo ${pelada.number}`, title: pelada.peladaName } : undefined
        }
        onBack={() => router.push(pelada ? `/peladas/${pelada.peladaId}` : '/')}
        backLabel={pelada ? 'Voltar à pelada' : 'Sair e continuar a partida depois'}
      />

      <section
        aria-label="Placar ao vivo"
        className="gradient-hero relative mt-3 overflow-hidden rounded-[28px] p-5 text-white shadow-soft"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 size-60 rounded-full border border-white/10"
        />
        <div className="relative">
          <div className="flex items-center justify-between gap-3 text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/65">
            <span className="flex items-center gap-2">
              <span
                className={cn('size-2 rounded-full bg-white', running && 'motion-safe:animate-pulse')}
                aria-hidden="true"
              />
              {running ? 'Ao vivo' : 'Cronômetro pausado'}
            </span>
            <span>{formatShortDate(ongoing.startedAt ?? ongoing.createdAt)}</span>
          </div>

          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-white/85">{teamLabel(teamA)}</p>
              <p
                className="mt-1 text-[56px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums"
                aria-label={`${teamA.name}: ${score.a} gols`}
              >
                {score.a}
              </p>
            </div>
            <span className="pb-2.5 text-[20px] font-extrabold text-white/40" aria-hidden="true">
              x
            </span>
            <div className="min-w-0 text-right">
              <p className="truncate text-[14px] font-bold text-white/85">{teamLabel(teamB)}</p>
              <p
                className="mt-1 text-[56px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums"
                aria-label={`${teamB.name}: ${score.b} gols`}
              >
                {score.b}
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-center">
            <div className="flex items-center gap-2.5 rounded-full bg-white/10 py-1.5 pl-4 pr-1.5 ring-1 ring-white/15">
              <Timer className="size-4 text-white/65" aria-hidden="true" />
              <span
                className="min-w-[52px] text-center text-[15px] font-bold tabular-nums"
                aria-label="Tempo de partida"
              >
                {formatClock(elapsed)}
              </span>
              <button
                type="button"
                onClick={running ? pauseTimer : resumeTimer}
                aria-label={running ? 'Pausar cronômetro' : 'Retomar cronômetro'}
                className="grid size-9 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95"
              >
                {running ? (
                  <Pause className="size-4" fill="currentColor" aria-hidden="true" />
                ) : (
                  <Play className="size-4 translate-x-px" fill="currentColor" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {[teamA, teamB].map((team) => (
          <button
            key={team.id}
            type="button"
            onClick={() => setGoalTeam(team.id)}
            aria-label={`Registrar gol do ${teamLabel(team)}`}
            className={cn(
              'flex h-20 flex-col items-center justify-center gap-1 rounded-[24px] px-3 text-white shadow-card transition hover:brightness-110 active:scale-[0.97]',
              team.id === 'a' ? 'gradient-team-a' : 'gradient-team-b',
            )}
          >
            <span className="flex items-center gap-2 text-[23px] font-extrabold leading-none tracking-[-0.01em]">
              <Volleyball className="size-[22px]" strokeWidth={2.2} aria-hidden="true" />
              GOL
            </span>
            <span className="max-w-full truncate text-[12.5px] font-semibold text-white/75">
              {teamLabel(team)}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3">
        <SectionLabel>Linha do tempo</SectionLabel>
        <button
          type="button"
          onClick={undoEvent}
          disabled={ongoing.events.length === 0}
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-card px-4 text-[12.5px] font-bold text-ink shadow-card ring-1 ring-border/70 transition hover:bg-sky active:scale-95 disabled:pointer-events-none disabled:opacity-40"
        >
          <Undo2 className="size-4" aria-hidden="true" />
          Desfazer
        </button>
      </div>

      {timeline.length === 0 ? (
        <div className="mt-3 flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky text-brand">
            <Volleyball className="size-5" aria-hidden="true" />
          </span>
          <p className="text-[13px] leading-snug text-subtle">
            Nenhum gol ainda. Quando a bola entrar, é só tocar em{' '}
            <span className="font-bold text-ink">Gol</span> do time que marcou.
          </p>
        </div>
      ) : (
        <ol className="mt-3 space-y-2.5" aria-live="polite">
          {timeline.map((event) => (
            <EventRow key={event.id} event={event} teamName={teamLabel(getTeam(ongoing.teams, event.teamId))} />
          ))}
        </ol>
      )}

      <StickyFooter>
        <button
          type="button"
          onClick={() => setConfirmFinish(true)}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-card text-[15.5px] font-bold text-ink shadow-soft ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
        >
          <Flag className="size-[18px]" aria-hidden="true" />
          {pelada ? 'Encerrar jogo' : 'Encerrar partida'}
        </button>
      </StickyFooter>

      {goalTeam ? <GoalSheet key={goalTeam} teamId={goalTeam} onClose={() => setGoalTeam(null)} /> : null}

      <ConfirmDialog
        open={confirmFinish}
        title={pelada ? 'Encerrar jogo?' : 'Encerrar partida?'}
        description={
          <>
            <span className="mt-1 block text-[15px] font-extrabold text-navy">
              {teamLabel(teamA)} {score.a} x {score.b} {teamLabel(teamB)}
            </span>
            {pelada
              ? 'O resultado entra na tabela da pelada e a partida vai para o histórico.'
              : 'O placar vai para o histórico e os destaques do dia serão calculados na hora.'}
          </>
        }
        confirmLabel="Encerrar e ver destaques"
        cancelLabel="Continuar jogando"
        onClose={() => setConfirmFinish(false)}
        onConfirm={() => {
          setConfirmFinish(false)
          const match = finishMatch()
          if (match) router.push(`/resumo/${match.id}`)
        }}
      />
    </div>
  )
}

function GoalSheet({ teamId, onClose }: { teamId: TeamId; onClose: () => void }) {
  const { ongoing, addEvent } = useStats()
  const [ownGoal, setOwnGoal] = useState(false)
  const [step, setStep] = useState<'scorer' | 'assist'>('scorer')
  const [scorer, setScorer] = useState<TeamPlayer | null>(null)

  if (!ongoing) return null

  const scoringTeam = getTeam(ongoing.teams, teamId)
  const opponent = getTeam(ongoing.teams, otherTeamId(teamId))
  const pickerTeam = ownGoal ? opponent : scoringTeam

  const title =
    step === 'assist' ? 'Quem deu a assistência?' : ownGoal ? 'Quem fez o gol contra?' : 'Quem fez o gol?'
  const description =
    step === 'assist' ? (
      <>
        <span className="font-bold text-navy">{scorer?.name}</span> marcou para o {teamLabel(scoringTeam)}
      </>
    ) : ownGoal ? (
      `Gol contra de um jogador do ${teamLabel(opponent)} — vale para o ${teamLabel(scoringTeam)}`
    ) : (
      `Gol do ${teamLabel(scoringTeam)}`
    )

  function handlePickScorer(player: TeamPlayer) {
    if (ownGoal) {
      addEvent({
        teamId,
        scorerId: player.id,
        scorerName: player.name,
        assistId: null,
        assistName: null,
        ownGoal: true,
        minute: currentMinute(ongoing!.timer),
      })
      onClose()
      return
    }
    setScorer(player)
    setStep('assist')
  }

  function handlePickAssist(player: TeamPlayer | null) {
    if (!scorer) return
    addEvent({
      teamId,
      scorerId: scorer.id,
      scorerName: scorer.name,
      assistId: player?.id ?? null,
      assistName: player?.name ?? null,
      ownGoal: false,
      minute: currentMinute(ongoing!.timer),
    })
    onClose()
  }

  function toggleOwnGoal() {
    setOwnGoal((value) => !value)
    setScorer(null)
    setStep('scorer')
  }

  return (
    <Modal open onClose={onClose} title={title} description={description}>
      {step === 'assist' && scorer ? (
        <>
          <button
            type="button"
            onClick={() => {
              setStep('scorer')
              setScorer(null)
            }}
            className="mb-3 inline-flex h-10 items-center gap-1 rounded-full pr-3 text-[13px] font-bold text-brand transition hover:text-navy"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Trocar quem fez o gol
          </button>

          <ul className="space-y-2">
            <li>
              <button
                type="button"
                onClick={() => handlePickAssist(null)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-left text-[15px] font-bold text-navy transition hover:bg-sky active:scale-[0.99]"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-card text-subtle">
                  <Minus className="size-4" aria-hidden="true" />
                </span>
                Sem assistência
              </button>
            </li>
            {scoringTeam.roster
              .filter((player) => player.id !== scorer.id)
              .map((player) => (
                <li key={player.id}>
                  <button
                    type="button"
                    onClick={() => handlePickAssist(player)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-background px-4 py-3 text-left text-[15px] font-bold text-ink ring-1 ring-border/70 transition hover:bg-sky active:scale-[0.99]"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sky text-[11px] font-extrabold text-brand">
                      {initials(player.name)}
                    </span>
                    <span className="truncate">{player.name}</span>
                  </button>
                </li>
              ))}
          </ul>
          {scoringTeam.roster.length <= 1 ? (
            <p className="mt-3 text-center text-[12.5px] text-subtle">
              Ninguém mais no time para dar a assistência.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <ul className="max-h-[46dvh] space-y-2 overflow-y-auto">
            {pickerTeam.roster.map((player) => (
              <li key={player.id}>
                <button
                  type="button"
                  onClick={() => handlePickScorer(player)}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-3 rounded-2xl bg-background px-4 py-3 text-left text-[15px] font-bold text-ink ring-1 ring-border/70 transition active:scale-[0.99]',
                    ownGoal ? 'hover:bg-ink hover:text-white' : 'hover:bg-sky',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-extrabold',
                      ownGoal ? 'bg-ink/10 text-ink' : 'bg-sky text-brand',
                    )}
                  >
                    {initials(player.name)}
                  </span>
                  <span className="truncate">{player.name}</span>
                </button>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={toggleOwnGoal}
            aria-pressed={ownGoal}
            className={cn(
              'mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[13.5px] font-bold transition active:scale-[0.99]',
              ownGoal ? 'bg-ink text-white' : 'bg-muted text-subtle hover:bg-sky hover:text-navy',
            )}
          >
            <Repeat className="size-4" aria-hidden="true" />
            {ownGoal ? 'Voltar para gol normal' : 'Foi gol contra'}
          </button>
        </>
      )}
    </Modal>
  )
}
