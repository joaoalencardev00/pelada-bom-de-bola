'use client'

import { ChevronLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

const DEFAULT_STEPS = ['Presentes', 'Times', 'Partida'] as const

interface FlowHeaderProps {
  step: number
  steps?: readonly string[]
  context?: { eyebrow: string; title: string }
  stepsLabel?: string
  onBack: () => void
  backLabel: string
}

export function FlowHeader({
  step,
  steps = DEFAULT_STEPS,
  context,
  stepsLabel = 'Etapas',
  onBack,
  backLabel,
}: FlowHeaderProps) {
  return (
    <header className="sticky top-0 z-30 -mx-5 bg-background/90 px-5 pb-3 pt-4 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-ink shadow-card ring-1 ring-border/60 transition hover:bg-sky active:scale-95"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        {context ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.16em] text-subtle">
              {context.eyebrow}
            </p>
            <p className="mt-0.5 truncate text-[15px] font-extrabold leading-tight text-navy">{context.title}</p>
          </div>
        ) : (
          <ol className="flex flex-1 items-center gap-2" aria-label={stepsLabel}>
            {steps.map((label, index) => {
              const number = index + 1
              const active = number === step
              return (
                <li key={label} className="flex-1" aria-current={active ? 'step' : undefined}>
                  <div
                    className={cn(
                      'h-1.5 rounded-full transition-colors',
                      number <= step ? 'bg-brand' : 'bg-border',
                    )}
                  />
                  <p
                    className={cn(
                      'mt-1.5 truncate text-[10.5px] font-bold uppercase',
                      steps.length > 3 ? 'tracking-[0.06em]' : 'tracking-[0.12em]',
                      active ? 'text-brand' : number < step ? 'text-navy' : 'text-subtle/70',
                    )}
                  >
                    {label}
                  </p>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </header>
  )
}
