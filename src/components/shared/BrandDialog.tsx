'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function BrandDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    if (!element) return
    element.showModal()
    close.current?.focus()
    return () => {
      if (element.open) element.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])

  return (
    <dialog ref={dialog} aria-label={title} onCancel={(event) => { event.preventDefault(); onClose() }}
      className="brand-surface m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg border p-4 backdrop:bg-[#111e2e]/75 sm:p-6">
      <header className="flex items-start justify-between gap-3 border-b border-[var(--av-line)] pb-3">
        <h2 className="min-w-0 break-words text-xl font-extrabold">{title}</h2>
        <button type="button" ref={close} onClick={onClose} aria-label="Fechar" className="brand-icon-control shrink-0"><X className="h-5 w-5" aria-hidden="true" /></button>
      </header>
      {children}
    </dialog>
  )
}
