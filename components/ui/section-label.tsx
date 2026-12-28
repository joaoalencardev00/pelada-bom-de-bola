import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2 className={cn('text-[11px] font-bold uppercase tracking-[0.2em] text-subtle', className)}>{children}</h2>
  )
}
