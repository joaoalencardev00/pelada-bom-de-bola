'use client'

import Link from 'next/link'
import { ChevronRight, Trophy } from 'lucide-react'
import { plural } from '@/lib/format'
import { getPeladaStatus } from '@/lib/pelada'
import { useStats } from '@/lib/store'

export function PeladaSpotlight() {
  const { hydrated, peladas, matches } = useStats()

  if (!hydrated) return <div className="h-[92px] animate-pulse rounded-[24px] bg-card shadow-card" />

  const active = peladas
    .map((pelada) => ({ pelada, status: getPeladaStatus(pelada, matches) }))
    .filter((item) => !item.status.complete)
    .sort((x, y) => y.pelada.createdAt - x.pelada.createdAt)
  const current = active[0]

  if (!current) {
    return (
      <Link
        href="/peladas"
        className="group flex items-center gap-3 rounded-[24px] bg-card p-4 shadow-card ring-1 ring-border/60 transition hover:bg-sky/40 active:scale-[0.99]"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-brand">
          <Trophy className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15.5px] font-extrabold leading-tight text-navy">Modo pelada</span>
          <span className="mt-0.5 block text-[12.5px] font-medium leading-snug text-subtle">
            Quem ganha fica, fila de times e campeão no final
          </span>
        </span>
        <ChevronRight
          className="size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
          aria-hidden="true"
        />
      </Link>
    )
  }

  const { pelada, status } = current
  const leader = status.playedGames > 0 ? status.standings[0] : null

  return (
    <Link
      href={`/peladas/${pelada.id}`}
      className="group block rounded-[24px] bg-card p-4 shadow-card ring-1 ring-border/60 transition hover:-translate-y-0.5 hover:shadow-soft active:translate-y-0 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-brand">
          <Trophy className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand">
            Pelada em andamento
          </span>
          <span className="mt-0.5 block truncate text-[17px] font-extrabold leading-tight text-navy">
            {pelada.name}
          </span>
        </span>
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
  )
}
