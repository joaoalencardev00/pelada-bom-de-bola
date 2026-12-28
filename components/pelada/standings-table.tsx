import { formatGoalDiff, type StandingRow } from '@/lib/pelada'
import { cn } from '@/lib/utils'

const GRID = 'grid-cols-[24px_minmax(0,1fr)_30px_25px_25px_25px_25px_34px]'

export function StandingsTable({ rows }: { rows: StandingRow[] }) {
  return (
    <div>
      <div
        className={cn(
          'grid items-center gap-x-1.5 border-b border-border px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-subtle sm:px-4',
          GRID,
        )}
      >
        <span aria-hidden="true">#</span>
        <span>Time</span>
        <abbr title="Pontos" className="text-center no-underline">
          P
        </abbr>
        <abbr title="Jogos" className="text-center no-underline">
          J
        </abbr>
        <abbr title="Vitórias" className="text-center no-underline">
          V
        </abbr>
        <abbr title="Empates" className="text-center no-underline">
          E
        </abbr>
        <abbr title="Derrotas" className="text-center no-underline">
          D
        </abbr>
        <abbr title="Saldo de gols" className="text-center no-underline">
          SG
        </abbr>
      </div>

      <ol className="divide-y divide-border">
        {rows.map((row) => {
          const leading = row.position === 1 && row.played > 0
          return (
            <li key={row.teamId} className={cn('grid items-center gap-x-1.5 px-3 py-3 sm:px-4', GRID)}>
              <span
                className={cn(
                  'grid size-6 place-items-center rounded-full text-[11px] font-extrabold tabular-nums',
                  leading ? 'bg-sky text-brand' : 'bg-muted text-subtle',
                )}
                aria-label={`${row.position}º lugar`}
              >
                {row.position}
              </span>
              <span className="truncate text-[14px] font-bold text-ink" title={row.name}>
                {row.name}
              </span>
              <span className="text-center text-[15px] font-extrabold tabular-nums text-navy" aria-label={`${row.points} pontos`}>
                {row.points}
              </span>
              <span className="text-center text-[13px] font-semibold tabular-nums text-subtle">{row.played}</span>
              <span className="text-center text-[13px] font-semibold tabular-nums text-subtle">{row.wins}</span>
              <span className="text-center text-[13px] font-semibold tabular-nums text-subtle">{row.draws}</span>
              <span className="text-center text-[13px] font-semibold tabular-nums text-subtle">{row.losses}</span>
              <span className="text-center text-[13px] font-bold tabular-nums text-ink">{formatGoalDiff(row.goalDiff)}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
