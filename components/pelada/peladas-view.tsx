'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { ChevronRight, Plus, Trophy } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { SectionLabel } from '@/components/ui/section-label'
import { formatShortDate, plural } from '@/lib/format'
import { getPeladaStatus } from '@/lib/pelada'
import { ScheduleSection } from '@/components/pelada/schedule-section'
import { useStats } from '@/lib/store'

export function PeladasView() {
  const { hydrated, peladas, matches } = useStats()

  const rows = useMemo(
    () => peladas.map((pelada) => ({ pelada, status: getPeladaStatus(pelada, matches) })),
    [peladas, matches],
  )

  const active = useMemo(
    () =>
      rows
        .filter((row) => !row.status.complete)
        .sort((x, y) => y.pelada.createdAt - x.pelada.createdAt),
    [rows],
  )

  const finished = useMemo(
    () =>
      rows
        .filter((row) => row.status.complete)
        .sort((x, y) => (y.pelada.finishedAt ?? y.pelada.createdAt) - (x.pelada.finishedAt ?? x.pelada.createdAt)),
    [rows],
  )

  if (!hydrated) return <PageLoading />

  const total = peladas.length
  let subtitle = 'Vários jogos com quem ganha fica, tabela de pontos e campeão no final'
  if (total > 0) {
    subtitle =
      active.length > 0
        ? `${plural(total, 'pelada', 'peladas')} · ${active.length} em andamento`
        : plural(total, 'pelada encerrada', 'peladas encerradas')
  }

  return (
    <main className="min-h-dvh pb-16">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader title="Peladas" subtitle={subtitle} backHref="/" backLabel="Voltar ao início" />

        <ScheduleSection variant="lista" />

        {total === 0 ? (
          <div className="rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<Trophy className="size-6" strokeWidth={1.9} />}
              title="Nenhuma pelada ainda"
              description="Monte os times, jogue com a regra quem ganha fica e acompanhe a tabela até o campeão sair."
            >
              <Link
                href="/peladas/novo"
                className="gradient-primary flex h-13 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white shadow-card"
              >
                <Plus className="size-5" strokeWidth={2.5} aria-hidden="true" />
                Criar pelada
              </Link>
            </EmptyState>
          </div>
        ) : (
          <>
            <Link
              href="/peladas/novo"
              className="gradient-primary mb-7 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
            >
              <Plus className="size-5" strokeWidth={2.5} aria-hidden="true" />
              Nova pelada
            </Link>

            {active.length > 0 ? (
              <section aria-label="Peladas em andamento">
                <SectionLabel className="mb-3">Em andamento</SectionLabel>
                <ul className="space-y-3">
                  {active.map(({ pelada, status }) => {
                    const leader = status.playedGames > 0 ? status.standings[0] : null
                    return (
                      <li key={pelada.id}>
                        <Link
                          href={`/peladas/${pelada.id}`}
                          className="group block rounded-[24px] bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-soft active:translate-y-0 sm:p-5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand">
                                Quem ganha fica · {plural(pelada.teams.length, 'time', 'times')}
                              </p>
                              <h2 className="mt-1 truncate text-[18px] font-extrabold leading-tight text-navy">
                                {pelada.name}
                              </h2>
                            </div>
                            <ChevronRight
                              className="mt-0.5 size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                              aria-hidden="true"
                            />
                          </div>

                          <p className="mt-3 truncate text-[12.5px] font-medium text-subtle">
                            {plural(status.playedGames, 'jogo disputado', 'jogos disputados')}
                            {leader ? (
                              <>
                                {' · '}Líder: <span className="font-bold text-ink">{leader.name}</span> ·{' '}
                                {plural(leader.points, 'ponto', 'pontos')}
                              </>
                            ) : (
                              ' · nenhum resultado ainda'
                            )}
                          </p>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ) : null}

            {finished.length > 0 ? (
              <section className={active.length > 0 ? 'mt-8' : undefined} aria-label="Peladas encerradas">
                <SectionLabel className="mb-3">Encerradas</SectionLabel>
                <ul className="space-y-3">
                  {finished.map(({ pelada, status }) => (
                    <li key={pelada.id}>
                      <Link
                        href={`/peladas/${pelada.id}`}
                        className="group flex items-center gap-3 rounded-[24px] bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-soft active:translate-y-0 sm:p-5"
                      >
                        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-brand">
                          <Trophy className="size-5" strokeWidth={1.9} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10.5px] font-bold uppercase tracking-[0.16em] text-subtle">
                            {status.champion
                              ? `Campeão · ${formatShortDate(pelada.finishedAt ?? pelada.createdAt)}`
                              : formatShortDate(pelada.finishedAt ?? pelada.createdAt)}
                          </span>
                          <span className="mt-0.5 block truncate text-[17px] font-extrabold leading-tight text-navy">
                            {pelada.name}
                          </span>
                          <span className="mt-0.5 block truncate text-[12.5px] font-medium text-subtle">
                            {status.champion
                              ? `${status.champion.name} · ${plural(status.champion.points, 'ponto', 'pontos')}`
                              : plural(status.playedGames, 'jogo disputado', 'jogos disputados')}
                          </span>
                        </span>
                        <ChevronRight
                          className="size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>
    </main>
  )
}
