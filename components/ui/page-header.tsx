import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  backHref: string
  backLabel?: string
  action?: ReactNode
}

export function PageHeader({ title, subtitle, backHref, backLabel = 'Voltar', action }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-30 -mx-5 mb-4 flex items-center gap-3 bg-background/90 px-5 pb-3 pt-4 backdrop-blur-md">
      <Link
        href={backHref}
        aria-label={backLabel}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-ink shadow-card ring-1 ring-border/60 transition hover:bg-sky active:scale-95"
      >
        <ChevronLeft className="size-5" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-navy">{title}</h1>
        {subtitle ? <p className="mt-0.5 truncate text-[12.5px] font-medium text-subtle">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  )
}
