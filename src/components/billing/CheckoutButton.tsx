'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, ExternalLink, LoaderCircle, LockKeyhole, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers'

type CheckoutButtonProps = {
  interval: 'MONTHLY' | 'ANNUAL'
  children: React.ReactNode
  className?: string
  priceLabel?: string
  autoOpen?: boolean
}

export function CheckoutButton({
  interval,
  children,
  className = '',
  priceLabel,
  autoOpen = false,
}: CheckoutButtonProps) {
  const router = useRouter()
  const { user, isLoading: authLoading } = useAuth()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const requestKey = useRef<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const autoOpened = useRef(false)
  const intervalLabel = interval === 'ANNUAL' ? 'Plano Pro anual' : 'Plano Pro mensal'

  useEffect(() => {
    if (!autoOpen || autoOpened.current) return
    autoOpened.current = true
    setOpen(true)
  }, [autoOpen])

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) {
      element.showModal()
      closeButton.current?.focus()
    } else if (!open && element.open) {
      element.close()
    }
  }, [open])

  async function startCheckout() {
    if (loading || authLoading) return
    if (!user) {
      setOpen(false)
      router.push(`/sign-in?redirect=${encodeURIComponent(`/dashboard/assinatura?checkout=${interval}`)}`)
      return
    }

    setLoading(true)
    requestKey.current ||= globalThis.crypto?.randomUUID?.() || `${Date.now()}-${interval}`
    const checkoutWindow = window.open('about:blank', '_blank')
    if (checkoutWindow) checkoutWindow.opener = null

    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': requestKey.current,
        },
        body: JSON.stringify({ billingInterval: interval }),
      })
      const payload = await response.json().catch(() => ({})) as { error?: string; checkoutUrl?: string; pendingUrl?: string }
      if (response.status === 401) {
        checkoutWindow?.close()
        setOpen(false)
        router.push(`/sign-in?redirect=${encodeURIComponent(`/dashboard/assinatura?checkout=${interval}`)}`)
        return
      }
      if (!response.ok || !payload.checkoutUrl) throw new Error(payload.error || 'Não foi possível iniciar o checkout.')

      if (checkoutWindow) {
        checkoutWindow.location.href = payload.checkoutUrl
        setOpen(false)
        router.push(payload.pendingUrl || '/dashboard/assinatura?payment=pending')
      } else {
        window.location.assign(payload.checkoutUrl)
      }
    } catch (error) {
      checkoutWindow?.close()
      toast.error(error instanceof Error ? error.message : 'Falha ao iniciar o checkout.')
      setLoading(false)
    }
  }

  return <>
    <button
      type="button"
      ref={trigger}
      onClick={() => setOpen(true)}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={`checkout-dialog-${interval}`}
      disabled={loading}
      className={className}
    >
      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
      {loading ? 'Preparando pagamento...' : children}
    </button>

    <dialog
      ref={dialog}
      id={`checkout-dialog-${interval}`}
      aria-labelledby={`checkout-title-${interval}`}
      onCancel={(event) => { event.preventDefault(); if (!loading) setOpen(false) }}
      onClose={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()) }}
      onClick={(event) => {
        if (event.target !== event.currentTarget || loading) return
        const bounds = event.currentTarget.getBoundingClientRect()
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setOpen(false)
      }}
      className="brand-surface fixed inset-x-0 bottom-0 top-auto m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-lg border p-0 backdrop:bg-[#111e2e]/75 sm:inset-y-0 sm:m-auto sm:h-fit sm:max-w-xl sm:rounded-lg"
    >
        <div className="brand-dark-strip px-6 pb-6 pt-6 sm:px-8">
          <div className="relative flex items-start justify-between gap-5">
            <div>
              <span className="inline-flex items-center gap-2 text-sm text-blue-100">
                <ShieldCheck className="h-4 w-4" /> Pagamento protegido
              </span>
              <h2 id={`checkout-title-${interval}`} className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Revise sua assinatura</h2>
              <p className="mt-2 text-sm leading-relaxed text-blue-100">Revise o plano antes de seguir para o ambiente seguro da Avanço Concursos.</p>
            </div>
            <button ref={closeButton} type="button" onClick={() => setOpen(false)} disabled={loading} aria-label="Fechar" className="min-h-11 min-w-11 rounded-md bg-white/10 p-2 text-white transition hover:bg-white/20 disabled:opacity-50">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="brand-inset flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="brand-muted text-sm font-bold">Plano selecionado</p>
              <p className="mt-1 text-xl font-black text-[#06183d]">{intervalLabel}</p>
              <p className="mt-1 text-sm text-slate-600">Acesso por {interval === 'ANNUAL' ? '12 meses' : '1 mês'} após a confirmação.</p>
            </div>
            {priceLabel && priceLabel !== 'A definir' && <p className="shrink-0 text-right text-xl font-black text-[#06183d]">R$ {priceLabel}</p>}
          </div>

          <div className="mt-6 space-y-3 text-sm text-slate-700">
            <p className="flex items-start gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />Seu acesso Pro é liberado automaticamente depois que o pedido for confirmado.</p>
            <p className="flex items-start gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />O Avanço Simulados não recebe nem armazena os dados completos do seu cartão.</p>
            <p className="flex items-start gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />A página de assinatura continuará acompanhando o status do pagamento.</p>
          </div>

          <div className="brand-status-warning mt-5 text-sm">
            <p className="font-black">Use o mesmo e-mail da sua conta</p>
            <p className="mt-1 break-all">{user?.email || 'Entre na sua conta antes de continuar.'}</p>
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-[1fr_auto]">
            <button
              type="button"
              onClick={startCheckout}
              disabled={loading || authLoading}
              className="brand-cta gap-2 disabled:cursor-wait"
            >
              {loading || authLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : user ? <ExternalLink className="h-4 w-4" /> : <LockKeyhole className="h-4 w-4" />}
              {authLoading ? 'Verificando conta...' : loading ? 'Abrindo pagamento...' : user ? 'Ir para pagamento seguro' : 'Entrar para assinar'}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={loading} className="brand-cta brand-secondary">Agora não</button>
          </div>
          <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">O pagamento abre em uma nova aba da loja Avanço Concursos. Esta página permanece aberta para confirmar a ativação.</p>
        </div>
    </dialog>
  </>
}
