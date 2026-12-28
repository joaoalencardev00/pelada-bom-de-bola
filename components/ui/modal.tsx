'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children: ReactNode
  variant?: 'sheet' | 'center'
  hideClose?: boolean
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  variant = 'sheet',
  hideClose = false,
}: ModalProps) {
  const [mounted, setMounted] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (focusable.length === 0) {
        event.preventDefault()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (!panelRef.current.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const frame = window.requestAnimationFrame(() => panelRef.current?.focus())

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      window.cancelAnimationFrame(frame)
    }
  }, [open])

  if (!mounted || !open) return null

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-50 flex justify-center',
        variant === 'sheet' ? 'items-end sm:items-center sm:px-4' : 'items-center px-4',
      )}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="animate-overlay absolute inset-0 bg-navy/55 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative max-h-[88dvh] w-full overflow-y-auto bg-card shadow-soft outline-none',
          variant === 'sheet'
            ? 'animate-sheet-up rounded-t-[28px] px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-5 sm:mb-6 sm:max-w-[560px] sm:rounded-[28px] sm:p-6'
            : 'animate-rise max-w-[400px] rounded-[28px] p-6',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[19px] font-extrabold leading-tight tracking-[-0.01em] text-navy">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-[13.5px] leading-snug text-subtle">
                {description}
              </p>
            ) : null}
          </div>
          {!hideClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="-mr-1 -mt-1 grid size-10 shrink-0 place-items-center rounded-full bg-muted text-subtle transition hover:bg-sky hover:text-navy active:scale-95"
            >
              <X className="size-5" />
            </button>
          ) : null}
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
