'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Award, CalendarDays, ChevronRight, Crown, Medal, Target, Trophy } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { formatMatchDate, plural } from '@/lib/format'
import { buildSeasonRanking, computeDayHighlights, SEASON_POINTS, teamLabel } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { cn } from '@/lib/utils'

type RankingMetric = 'temporada' | 'gols' | 'assistencias'
type SortKey = 'pontos' | 'partidas' | 'gols' | 'assistencias' | 'vitorias'
type SortDir = 'asc' | 'desc'

const STAT_COLUMNS: { key: SortKey; label: string; title: string }[] = [
  { key: 'pontos', label: 'Pts', title: 'Pontos da temporada' },
  { key: 'partidas', label: 'J', title: 'Jogos' },
  { key: 'gols', label: 'G', title: 'Gols' },
  { key: 'assistencias', label: 'A', title: 'Assistências' },
  { key: 'vitorias', label: 'V', title: 'Vitórias' },
]

const RANKING_GRID = 'grid-cols-[minmax(0,1fr)_40px_32px_32px_32px_32px]'

export function HistoryView() {
  const { hydrated, matches } = useStats()
  const [tab, setTab] = useState<'matches' | 'ranking'>('matches')
  const [metric, setMetric] = useState<RankingMetric>('temporada')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'pontos', dir: 'desc' })

  // Atalho da tela inicial: /historico?aba=ranking abre direto no ranking da temporada.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('aba') === 'ranking') setTab('ranking')
  }, [])

  const ended = useMemo(() => [...matches].sort((a, b) => b.endedAt - a.endedAt), [matches])
  const ranking = useMemo(() => buildSeasonRanking(matches), [matches])

  const sortedRanking = useMemo(() => {
    return [...ranking].sort((x, y) => {
      const diff = x[sort.key] - y[sort.key]
      if (diff !== 0) return sort.dir === 'desc' ? -diff : diff
      const metricKey = metric === 'temporada' ? 'pontos' : metric
      return (
        y[metricKey] - x[metricKey] ||
        y.pontos - x.pontos ||
        y.gols - x.gols ||
        y.assistencias - x.assistencias ||
        x.name.localeCompare(y.name, 'pt-BR', { sensitivity: 'base' })
      )
    })
  }, [ranking, sort, metric])

  if (!hydrated) return <PageLoading />

  function changeMetric(next: RankingMetric) {
    setMetric(next)
    setSort({ key: next === 'temporada' ? 'pontos' : next, dir: 'desc' })
  }

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' },
    )
  }

  return (
    <main className="min-h-dvh pb-16">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader
          title="Histórico"
          subtitle={
            ended.length > 0
              ? plural(ended.length, 'partida encerrada', 'partidas encerradas')
              : 'Suas partidas ficam guardadas aqui'
          }
          backHref="/"
          backLabel="Voltar ao início"
        />

        <div
          role="tablist"
          aria-label="Seções do histórico"
          className="grid grid-cols-2 gap-1 rounded-2xl bg-card p-1 shadow-card ring-1 ring-border/70"
        >
          <button
            type="button"
            role="tab"
            id="tab-partidas"
            aria-selected={tab === 'matches'}
            aria-controls="panel-partidas"
            onClick={() => setTab('matches')}
            className={cn(
              'h-11 rounded-xl text-[13.5px] font-bold transition',
              tab === 'matches' ? 'gradient-primary text-white shadow-card' : 'text-subtle hover:bg-sky hover:text-navy',
            )}
          >
            Partidas
          </button>
          <button
            type="button"
            role="tab"
            id="tab-ranking"
            aria-selected={tab === 'ranking'}
            aria-controls="panel-ranking"
            onClick={() => setTab('ranking')}
            className={cn(
              'h-11 rounded-xl text-[13.5px] font-bold transition',
              tab === 'ranking' ? 'gradient-primary text-white shadow-card' : 'text-subtle hover:bg-sky hover:text-navy',
            )}
          >
            Ranking da temporada
          </button>
        </div>

        {tab === 'matches' ? (
          <section id="panel-partidas" role="tabpanel" aria-labelledby="tab-partidas">
            {ended.length === 0 ? (
              <div className="mt-4 rounded-[28px] bg-card shadow-card">
                <EmptyState
                  icon={<CalendarDays className="size-6" strokeWidth={1.9} />}
                  title="Nenhuma partida encerrada"
                  description="O histórico aparece aqui depois que você encerrar a primeira partida."
                >
                  <Link
                    href="/"
                    className="gradient-primary flex h-13 items-center justify-center rounded-2xl text-[15px] font-bold text-white shadow-card"
                  >
                    Voltar ao início
                  </Link>
                </EmptyState>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {ended.map((match) => {
                  const highlights = computeDayHighlights(match.events, match.teams, match.penalties)
                  const [teamA, teamB] = match.teams
                  return (
                    <li key={match.id}>
                      <Link
                        href={`/historico/${match.id}`}
                        className="group block rounded-[24px] bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-soft active:translate-y-0 sm:p-5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 text-[10.5px] font-bold uppercase tracking-[0.16em] text-subtle">
                              {formatMatchDate(match.endedAt)}
                            </span>
                            {match.pelada ? (
                              <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-sky px-2 py-0.5 text-[10px] font-bold text-brand">
                                <Trophy className="size-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{match.pelada.name}</span>
                              </span>
                            ) : null}
                          </span>
                          <ChevronRight
                            className="size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                            aria-hidden="true"
                          />
                        </div>

                        <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                          <p className="truncate text-[15px] font-extrabold text-navy">{teamLabel(teamA)}</p>
                          <p className="text-[26px] font-extrabold leading-none tracking-[-0.02em] tabular-nums text-navy">
                            {highlights.score.a}
                            <span className="mx-1.5 text-[14px] font-bold text-subtle">x</span>
                            {highlights.score.b}
                          </p>
                          <p className="truncate text-right text-[15px] font-extrabold text-navy">
                            {teamLabel(teamB)}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5 text-[12.5px] text-subtle">
                          {highlights.topScorer ? (
                            <>
                              <Target className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
                              <span className="truncate">
                                Artilheiro do dia:{' '}
                                <span className="font-bold text-ink">{highlights.topScorer.name}</span> (
                                {highlights.topScorer.value} {highlights.topScorer.value === 1 ? 'gol' : 'gols'})
                              </span>
                            </>
                          ) : highlights.winner ? (
                            <span className="truncate">
                              Melhor time: <span className="font-bold text-ink">{teamLabel(highlights.winner)}</span>
                            </span>
                          ) : (
                            <span>Empate no placar</span>
                          )}
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ) : (
          <section id="panel-ranking" role="tabpanel" aria-labelledby="tab-ranking">
            <div className="mt-4 flex items-center gap-2">
              <div
                role="group"
                aria-label="Tipo de ranking"
                className="inline-flex rounded-2xl bg-card p-1 shadow-card ring-1 ring-border/70"
              >
                <button
                  type="button"
                  aria-pressed={metric === 'temporada'}
                  onClick={() => changeMetric('temporada')}
                  className={cn(
                    'inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[13px] font-bold transition',
                    metric === 'temporada' ? 'gradient-primary text-white shadow-card' : 'text-subtle hover:bg-sky hover:text-navy',
                  )}
                >
                  <Medal className="size-4" aria-hidden="true" />
                  Temporada
                </button>
                <button
                  type="button"
                  aria-pressed={metric === 'gols'}
                  onClick={() => changeMetric('gols')}
                  className={cn(
                    'inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[13px] font-bold transition',
                    metric === 'gols' ? 'gradient-primary text-white shadow-card' : 'text-subtle hover:bg-sky hover:text-navy',
                  )}
                >
                  <Target className="size-4" aria-hidden="true" />
                  Artilharia
                </button>
                <button
                  type="button"
                  aria-pressed={metric === 'assistencias'}
                  onClick={() => changeMetric('assistencias')}
                  className={cn(
                    'inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[13px] font-bold transition',
                    metric === 'assistencias'
                      ? 'gradient-primary text-white shadow-card'
                      : 'text-subtle hover:bg-sky hover:text-navy',
                  )}
                >
                  Assistências
                </button>
              </div>
            </div>

            {ranking.length === 0 ? (
              <div className="mt-4 rounded-[28px] bg-card shadow-card">
                <EmptyState
                  icon={<Award className="size-6" strokeWidth={1.9} />}
                  title="Ranking vazio"
                  description="Assim que a primeira partida terminar, os pontos da temporada aparecem aqui: gol vale 3, assistência vale 2 e vitória vale 1."
                />
              </div>
            ) : (
              <>
                <p className="mt-4 rounded-2xl bg-sky/50 px-4 py-3 text-center text-[12.5px] font-semibold leading-snug text-subtle ring-1 ring-brand/15">
                  Ranking da temporada: gol vale {SEASON_POINTS.gol} pontos, assistência vale{' '}
                  {SEASON_POINTS.assistencia} e vitória vale {SEASON_POINTS.vitoria}. Soma todas as
                  partidas encerradas, incluindo os jogos das peladas.
                </p>

                <ol aria-label="Pódio da temporada" className="mt-4 grid grid-cols-3 items-end gap-2.5">
                  {[ranking[1], ranking[0], ranking[2]].map((row, slot) => {
                    if (!row) return <li key={`vazio-${slot}`} aria-hidden="true" />
                    const position = slot === 1 ? 1 : slot === 0 ? 2 : 3
                    const isChampion = position === 1
                    return (
                      <li
                        key={row.playerId}
                        className={cn(
                          'flex flex-col items-center rounded-[24px] px-2 text-center shadow-card',
                          isChampion
                            ? 'gradient-primary pb-5 pt-4 text-white'
                            : 'bg-card pb-4 pt-3.5',
                        )}
                      >
                        {isChampion ? (
                          <Crown className="size-6 text-gold" strokeWidth={1.9} aria-hidden="true" />
                        ) : (
                          <Medal className="size-5 text-brand" strokeWidth={1.9} aria-hidden="true" />
                        )}
                        <span
                          className={cn(
                            'mt-1 text-[10px] font-extrabold uppercase tracking-[0.16em]',
                            isChampion ? 'text-white/70' : 'text-subtle',
                          )}
                        >
                          {position}º lugar
                        </span>
                        <span
                          className={cn(
                            'mt-1 w-full truncate text-[14px] font-extrabold leading-tight',
                            isChampion ? 'text-white' : 'text-navy',
                          )}
                          title={row.name}
                        >
                          {row.name}
                        </span>
                        <span
                          className={cn(
                            'mt-1 text-[12px] font-bold tabular-nums',
                            isChampion ? 'text-white/80' : 'text-subtle',
                          )}
                        >
                          {plural(row.pontos, 'ponto', 'pontos')}
                        </span>
                      </li>
                    )
                  })}
                </ol>
                <div className="mt-4 overflow-hidden rounded-[24px] bg-card shadow-card">
                  <div
                    className={cn(
                      'grid items-center gap-1 px-4 py-3 text-[10.5px] font-bold uppercase tracking-[0.1em] text-subtle',
                      RANKING_GRID,
                    )}
                  >
                    <span>Jogador</span>
                    {STAT_COLUMNS.map((column) => {
                      const active = sort.key === column.key
                      const Icon = active ? (sort.dir === 'desc' ? ArrowDown : ArrowUp) : ArrowUpDown
                      return (
                        <button
                          key={column.key}
                          type="button"
                          onClick={() => toggleSort(column.key)}
                          aria-label={`Ordenar por ${column.title.toLowerCase()}${
                            active ? (sort.dir === 'desc' ? ', do maior para o menor' : ', do menor para o maior') : ''
                          }`}
                          className={cn(
                            'flex h-9 items-center justify-center gap-0.5 rounded-lg text-[10.5px] font-bold uppercase tracking-[0.1em] transition hover:bg-sky',
                            active ? 'text-brand' : 'text-subtle',
                          )}
                        >
                          {column.label}
                          <Icon
                            className={cn('size-3 shrink-0', !active && 'opacity-40')}
                            aria-hidden="true"
                          />
                        </button>
                      )
                    })}
                  </div>

                  <ol className="divide-y divide-border">
                    {sortedRanking.map((row, index) => (
                      <li
                        key={row.playerId}
                        className={cn('grid items-center gap-1 px-4 py-3', RANKING_GRID)}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={cn(
                              'grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-extrabold tabular-nums',
                              index === 0 ? 'bg-sky text-brand' : 'bg-muted text-subtle',
                            )}
                          >
                            {index + 1}
                          </span>
                          <span className="truncate text-[14px] font-bold text-ink" title={row.name}>
                            {row.name}
                          </span>
                        </span>
                        {STAT_COLUMNS.map((column) => (
                          <span
                            key={column.key}
                            className={cn(
                              'text-center text-[14px] tabular-nums',
                              sort.key === column.key ? 'font-extrabold text-navy' : 'font-semibold text-subtle',
                            )}
                          >
                            {row[column.key]}
                          </span>
                        ))}
                      </li>
                    ))}
                  </ol>
                </div>

                <p className="mt-3 text-center text-[11.5px] leading-snug text-subtle">
                  Pts pontos da temporada · J jogos · G gols · A assistências · V vitórias. Toque nas letras para ordenar.
                </p>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  )
}
