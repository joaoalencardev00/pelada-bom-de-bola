'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Modal } from './modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  destructive = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} variant="center" hideClose>
      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          className={cn(
            'h-13 w-full rounded-2xl text-[15px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]',
            destructive ? 'bg-destructive' : 'gradient-primary',
          )}
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-13 w-full rounded-2xl bg-muted text-[15px] font-bold text-ink transition hover:bg-sky active:scale-[0.99]"
        >
          {cancelLabel}
        </button>
      </div>
    </Modal>
  )
}
