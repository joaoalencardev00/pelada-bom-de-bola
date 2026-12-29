'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CalendarDays, HandHeart, Target, Trash2, Trophy } from 'lucide-react'
import { EventRow } from '@/components/match/event-row'
import { StarAdjustment } from '@/components/stars/star-adjustment'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { SectionLabel } from '@/components/ui/section-label'
import { formatDuration, formatLongDate, formatMatchDate, plural } from '@/lib/format'
import {
  assistTally,
  computeDayHighlights,
  eventScore,
  getTeam,
  goalTally,
  teamLabel,
} from '@/lib/stats'
import { useStats } from '@/lib/store'
import { compareByPosition } from '@/lib/types'
import { cn } from '@/lib/utils'

export function MatchDetailView({ matchId }: { matchId: string }) {
  const router = useRouter()
  const { hydrated, matches, peladas, players, deleteMatch } = useStats()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const match = useMemo(() => matches.find((item) => item.id === matchId), [matches, matchId])

  if (!hydrated) return <PageLoading />

  if (!match) {
    return (
      <main className="min-h-dvh">
        <div className="mx-auto w-full max-w-[720px] px-5">
          <PageHeader title="Detalhes da partida" backHref="/historico" backLabel="Voltar ao histórico" />
          <div className="mt-4 rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<CalendarDays className="size-6" strokeWidth={1.9} />}
              title="Partida não encontrada"
              description="Ela pode ter sido excluída do histórico ou o endereço está errado."
            >
              <Link
                href="/historico"
                className="gradient-primary flex h-13 items-center justify-center rounded-2xl text-[15px] font-bold text-white shadow-card"
              >
                Ver histórico
              </Link>
            </EmptyState>
          </div>
        </div>
      </main>
    )
  }

  const highlights = computeDayHighlights(match.events, match.teams, match.penalties)
  const score = eventScore(match.events)
  const goalsMap = goalTally(match.events)
  const assistsMap = assistTally(match.events)
  const [teamA, teamB] = match.teams
  const goals = [...match.events].sort((x, y) => x.createdAt - y.createdAt)
  const pelada = match.pelada
  const peladaExists = pelada ? peladas.some((item) => item.id === pelada.id) : false

  return (
    <main className="min-h-dvh pb-16">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader
          title="Detalhes da partida"
          subtitle={formatLongDate(match.endedAt)}
          backHref="/historico"
          backLabel="Voltar ao histórico"
          action={
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Excluir partida do histórico"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-destructive shadow-card ring-1 ring-border/60 transition hover:bg-destructive/10 active:scale-95"
            >
              <Trash2 className="size-[18px]" aria-hidden="true" />
            </button>
          }
        />

        <section aria-label="Placar final" className="rounded-[28px] bg-card p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-subtle">
              {formatMatchDate(match.endedAt)}
            </span>
            {match.durationSeconds >= 60 ? (
              <span className="text-[11.5px] font-semibold text-subtle">
                Duração: {formatDuration(match.durationSeconds)}
              </span>
            ) : null}
          </div>

          {pelada ? (
            peladaExists ? (
              <Link
                href={`/peladas/${pelada.id}`}
                className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full bg-sky px-3 py-1.5 text-[11.5px] font-bold text-brand transition hover:bg-[#D5E8FB]"
              >
                <Trophy className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {pelada.name} · Jogo {pelada.number}
                </span>
              </Link>
            ) : (
              <span className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-[11.5px] font-bold text-subtle">
                <Trophy className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {pelada.name} · Jogo {pelada.number}
                </span>
              </span>
            )
          ) : null}

          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-subtle">{teamLabel(teamA)}</p>
              <p className="mt-1 text-[48px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums text-navy">
                {score.a}
              </p>
            </div>
            <span className="pb-2 text-[18px] font-extrabold text-subtle/50" aria-hidden="true">
              x
            </span>
            <div className="min-w-0 text-right">
              <p className="truncate text-[14px] font-bold text-subtle">{teamLabel(teamB)}</p>
              <p className="mt-1 text-[48px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums text-navy">
                {score.b}
              </p>
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            {highlights.winner ? (
              <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-sky px-4 py-2 text-[13px] font-bold text-navy">
                <Trophy className="size-4 shrink-0 text-brand" aria-hidden="true" />
                <span className="truncate">Melhor time: {teamLabel(highlights.winner)}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-[13px] font-bold text-subtle">
                Empate no placar
              </span>
            )}
          </div>
        </section>

        {highlights.penalties ? (
          <p className="mt-3 text-center text-[13px] font-bold text-navy">
            Pênaltis: {highlights.penalties.a} x {highlights.penalties.b}
            <span className="font-semibold text-subtle"> · não contam como gol na artilharia</span>
          </p>
        ) : null}

        <SectionLabel className="mb-3 mt-8">Destaques do dia</SectionLabel>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[22px] bg-card p-4 shadow-card">
            <span className="grid size-9 place-items-center rounded-full bg-sky text-brand">
              <Target className="size-[18px]" strokeWidth={2} aria-hidden="true" />
            </span>
            <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.13em] text-subtle">Artilheiro</p>
            <p className="mt-1 truncate text-[15px] font-extrabold text-navy">
              {highlights.topScorer?.name ?? 'Sem gols'}
            </p>
            <p className="text-[12px] text-subtle">
              {highlights.topScorer ? plural(highlights.topScorer.value, 'gol', 'gols') : 'Ninguém marcou'}
            </p>
          </div>
          <div className="rounded-[22px] bg-card p-4 shadow-card">
            <span className="grid size-9 place-items-center rounded-full bg-sky text-brand">
              <HandHeart className="size-[18px]" strokeWidth={2} aria-hidden="true" />
            </span>
            <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.13em] text-subtle">Garçom</p>
            <p className="mt-1 truncate text-[15px] font-extrabold text-navy">
              {highlights.topAssist?.name ?? 'Sem assistência'}
            </p>
            <p className="text-[12px] text-subtle">
              {highlights.topAssist
                ? plural(highlights.topAssist.value, 'assistência', 'assistências')
                : 'Ninguém deu assistência'}
            </p>
          </div>
        </div>

        <SectionLabel className="mb-3 mt-8">Times</SectionLabel>
        <div className="grid gap-3 sm:grid-cols-2">
          {match.teams.map((team) => {
            const isA = team.id === 'a'
            return (
              <section
                key={team.id}
                aria-label={`${teamLabel(team)} — jogadores`}
                className="overflow-hidden rounded-[24px] bg-card shadow-card"
              >
                <div
                  className={cn(
                    'flex items-center justify-between gap-2 px-4 py-3',
                    isA ? 'gradient-team-a' : 'gradient-team-b',
                  )}
                >
                  <h3 className="truncate text-[16px] font-extrabold text-white">{teamLabel(team)}</h3>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[12px] font-bold tabular-nums text-white">
                    {score[team.id]}
                  </span>
                </div>
                <ul className="divide-y divide-border">
                  {[...team.roster]
                    .sort((a, b) =>
                      compareByPosition(
                        { posicao: players.find((player) => player.id === a.id)?.posicao },
                        { posicao: players.find((player) => player.id === b.id)?.posicao },
                        a.name,
                        b.name,
                      ),
                    )
                    .map((member) => {
                    const memberGoals = goalsMap.get(member.id)?.value ?? 0
                    const memberAssists = assistsMap.get(member.id)?.value ?? 0
                    return (
                      <li key={member.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                        <span className="truncate text-[14px] font-bold text-ink">{member.name}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold">
                          {memberGoals > 0 ? (
                            <span className="rounded-full bg-sky px-2 py-0.5 tabular-nums text-brand">
                              {memberGoals} {memberGoals === 1 ? 'gol' : 'gols'}
                            </span>
                          ) : null}
                          {memberAssists > 0 ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 tabular-nums text-subtle">
                              {memberAssists} assist.
                            </span>
                          ) : null}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>

        <StarAdjustment
          sourceId={match.id}
          matches={[match]}
          kind="partida"
          returnHref={`/historico/${match.id}`}
        />

        <SectionLabel className="mb-3 mt-8">Gols da partida</SectionLabel>
        {goals.length === 0 ? (
          <div className="flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky text-brand">
              <Target className="size-5" aria-hidden="true" />
            </span>
            <p className="text-[13px] leading-snug text-subtle">
              Nenhum gol registrado — a partida terminou em {score.a} a {score.b}.
            </p>
          </div>
        ) : (
          <ol className="space-y-2.5">
            {goals.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                teamName={teamLabel(getTeam(match.teams, event.teamId))}
              />
            ))}
          </ol>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Excluir esta partida?"
        description={
          match.pelada
            ? 'Ela sai do histórico, os recordes são recalculados sem ela e o jogo sai da pelada. Não dá para desfazer.'
            : 'Ela sai do histórico e os recordes são recalculados sem ela. Não dá para desfazer.'
        }
        confirmLabel="Excluir do histórico"
        destructive
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false)
          deleteMatch(match.id)
          router.replace('/historico')
        }}
      />
    </main>
  )
}
