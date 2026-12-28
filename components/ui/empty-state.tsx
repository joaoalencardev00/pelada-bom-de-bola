import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  children?: ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, children, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      <span className="grid size-14 place-items-center rounded-full bg-sky text-brand">{icon}</span>
      <h3 className="mt-4 text-[16.5px] font-extrabold tracking-[-0.01em] text-navy">{title}</h3>
      <p className="mt-1.5 max-w-[34ch] text-[13.5px] leading-relaxed text-subtle">{description}</p>
      {children ? <div className="mt-5 w-full max-w-[280px]">{children}</div> : null}
    </div>
  )
}
