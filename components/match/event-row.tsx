import { cn } from '@/lib/utils'
import type { MatchEvent } from '@/lib/types'

export function EventRow({ event, teamName }: { event: MatchEvent; teamName: string }) {
  return (
    <li className="flex items-start gap-3 rounded-[22px] bg-card p-3.5 shadow-card">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky text-[12.5px] font-extrabold tabular-nums text-brand">
        {`${event.minute}'`}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[14px] font-extrabold leading-snug text-navy">
          {event.ownGoal ? `Gol contra de ${event.scorerName}` : `${event.scorerName} marcou`}
        </p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-subtle">
          {event.ownGoal ? (
            <>
              Valeu para o <span className="font-bold text-navy">{teamName}</span>
            </>
          ) : (
            <>
              <span className="font-bold text-navy">{teamName}</span>
              {event.assistName ? ` · assistência de ${event.assistName}` : ' · sem assistência'}
            </>
          )}
        </p>
      </div>
      <span
        className={cn('mt-1 size-2.5 shrink-0 rounded-full', event.teamId === 'a' ? 'bg-brand' : 'bg-ink')}
        aria-hidden="true"
      />
    </li>
  )
}
