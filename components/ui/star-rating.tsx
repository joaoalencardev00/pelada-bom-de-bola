'use client'

import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

interface StarRatingProps {
  /** Estrelas atuais, de 1 a 5. */
  value: number
  /** Quando presente, as estrelas viram botões tocáveis. */
  onChange?: (value: number) => void
  /** Nome do jogador, para os rótulos de acessibilidade. */
  label?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZES = {
  sm: { star: 'size-3.5', button: 'h-8 w-6' },
  md: { star: 'size-[18px]', button: 'h-11 w-8' },
  lg: { star: 'size-7', button: 'h-13 flex-1' },
} as const

/** Estrelas de 1 a 5 do jogador: só exibição ou tocáveis para trocar na hora. */
export function StarRating({ value, onChange, label, size = 'md', className }: StarRatingProps) {
  const clamped = Math.min(5, Math.max(1, Math.round(value)))
  const sizes = SIZES[size]

  if (!onChange) {
    return (
      <span
        className={cn('inline-flex items-center gap-0.5', className)}
        role="img"
        aria-label={label ? `${label}: ${clamped} de 5 estrelas` : `${clamped} de 5 estrelas`}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            aria-hidden="true"
            className={cn(sizes.star, star <= clamped ? 'fill-gold text-gold' : 'fill-border/60 text-border')}
          />
        ))}
      </span>
    )
  }

  return (
    <span
      className={cn('inline-flex items-center', size === 'lg' && 'flex w-full gap-1.5', className)}
      role="group"
      aria-label={label ? `Estrelas de ${label}` : 'Estrelas do jogador'}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= clamped
        return (
          <button
            key={star}
            type="button"
            aria-pressed={clamped === star}
            aria-label={
              label ? `Dar ${star} ${star === 1 ? 'estrela' : 'estrelas'} para ${label}` : `${star} estrelas`
            }
            onClick={() => onChange(star)}
            className={cn(
              'grid place-items-center rounded-xl transition active:scale-90',
              sizes.button,
              size === 'lg' && (active ? 'bg-sky ring-1 ring-brand/30' : 'bg-background ring-1 ring-border'),
            )}
          >
            <Star
              aria-hidden="true"
              className={cn(sizes.star, active ? 'fill-gold text-gold' : 'fill-border/60 text-border')}
            />
          </button>
        )
      })}
    </span>
  )
}
