'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { formatMatchDate } from '@/lib/format'
import { computeDayHighlights, teamLabel } from '@/lib/stats'
import type { Match } from '@/lib/types'

export function RecentMatchRow({ match }: { match: Match }) {
  const highlights = computeDayHighlights(match.events, match.teams, match.penalties)
  const [teamA, teamB] = match.teams

  return (
    <li>
      <Link
        href={`/historico/${match.id}`}
        className="group flex items-center gap-3 px-4 py-4 transition hover:bg-sky/40 active:bg-sky/70 sm:px-5"
      >
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-subtle">
            {formatMatchDate(match.endedAt)}
          </p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[16px] font-extrabold leading-snug text-navy">
            <span className="max-w-[10rem] truncate">{teamLabel(teamA)}</span>
            <span className="tabular-nums text-brand">{highlights.score.a}</span>
            <span className="text-[12.5px] font-bold text-subtle">x</span>
            <span className="tabular-nums text-brand">{highlights.score.b}</span>
            <span className="max-w-[10rem] truncate">{teamLabel(teamB)}</span>
          </p>
          {highlights.topScorer ? (
            <p className="mt-1 truncate text-[12.5px] text-subtle">
              Artilheiro: <span className="font-bold text-ink">{highlights.topScorer.name}</span>
              {highlights.topScorer.value > 1 ? ` (${highlights.topScorer.value} gols)` : ''}
            </p>
          ) : null}
        </div>
        <ChevronRight
          className="size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
          aria-hidden="true"
        />
      </Link>
    </li>
  )
}
