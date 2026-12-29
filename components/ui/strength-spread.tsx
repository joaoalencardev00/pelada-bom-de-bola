'use client'

import { Scale } from 'lucide-react'
import { strengthSpread } from '@/lib/pelada'
import { cn } from '@/lib/utils'

interface StrengthSpreadProps {
  /** Elencos dos times, com o nível (estrelas) de cada jogador. */
  rosters: { nivel?: number }[][]
  className?: string
}

/**
 * Selo com a diferença de força (soma das estrelas) entre o time mais forte e
 * o mais fraco, para a galera conferir que o sorteio ficou equilibrado.
 * Diferença 0 ganha destaque discreto de equilíbrio perfeito.
 */
export function StrengthSpread({ rosters, className }: StrengthSpreadProps) {
  if (rosters.length < 2 || rosters.every((roster) => roster.length === 0)) return null
  const spread = strengthSpread(rosters)
  const perfect = spread === 0
  return (
    <p
      className={cn(
        'flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-center text-[12.5px] font-bold tabular-nums',
        perfect ? 'bg-emerald-100 text-emerald-800' : 'bg-sky text-navy',
        className,
      )}
      aria-label={
        perfect
          ? 'Equilíbrio perfeito: diferença de força zero entre os times'
          : `Diferença de força entre o time mais forte e o mais fraco: ${spread}`
      }
    >
      <Scale className="size-4 shrink-0" aria-hidden="true" />
      {perfect ? 'Equilíbrio perfeito · diferença de força 0' : `Diferença de força: ${spread}`}
    </p>
  )
}
