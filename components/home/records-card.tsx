'use client'

import { useMemo } from 'react'
import { Crown, Flame, HandHeart, Target, Trophy, type LucideIcon } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { plural } from '@/lib/format'
import { computeRecords } from '@/lib/stats'
import type { Match } from '@/lib/types'

export function RecordsCard({ matches }: { matches: Match[] }) {
  const records = useMemo(() => computeRecords(matches), [matches])

  if (matches.length === 0) {
    return (
      <div className="rounded-[28px] bg-card shadow-card">
        <EmptyState
          icon={<Trophy className="size-6" strokeWidth={1.9} />}
          title="Sem recordes ainda"
          description="Assim que a primeira partida terminar, os destaques históricos aparecem aqui."
        />
      </div>
    )
  }

  const items: { label: string; icon: LucideIcon; name: string; detail: string }[] = [
    {
      label: 'Maior artilheiro',
      icon: Target,
      name: records.topScorer?.name ?? 'Sem registro',
      detail: records.topScorer ? plural(records.topScorer.value, 'gol', 'gols') : 'Nenhum gol marcado',
    },
    {
      label: 'Maior garçom',
      icon: HandHeart,
      name: records.topAssist?.name ?? 'Sem registro',
      detail: records.topAssist
        ? plural(records.topAssist.value, 'assistência', 'assistências')
        : 'Nenhuma assistência',
    },
    {
      label: 'Mais vitórias',
      icon: Crown,
      name: records.mostWins?.name ?? 'Sem registro',
      detail: records.mostWins ? plural(records.mostWins.value, 'vitória', 'vitórias') : 'Nenhuma vitória ainda',
    },
    {
      label: 'Maior goleada',
      icon: Flame,
      name: records.biggestWin?.winnerName ?? 'Sem registro',
      detail: records.biggestWin
        ? `${records.biggestWin.winnerGoals} x ${records.biggestWin.loserGoals} sobre ${records.biggestWin.loserName}`
        : 'Nenhuma goleada ainda',
    },
  ]

  return (
    <div className="rounded-[28px] bg-card p-3 shadow-card sm:p-4">
      <ul className="grid grid-cols-2 gap-2.5">
        {items.map(({ label, icon: Icon, name, detail }) => (
          <li key={label} className="rounded-[20px] bg-background p-3.5">
            <span className="grid size-9 place-items-center rounded-full bg-sky text-brand">
              <Icon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
            </span>
            <p className="mt-3 text-[10px] font-bold uppercase leading-tight tracking-[0.13em] text-subtle">{label}</p>
            <p className="mt-1 truncate text-[14.5px] font-extrabold leading-tight text-navy" title={name}>
              {name}
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-subtle">{detail}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
