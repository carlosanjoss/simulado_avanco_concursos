'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react'

type PaymentState = 'pending' | 'success' | 'failure'

async function readPaymentStatus(controller: AbortController) {
  const timeout = window.setTimeout(() => controller.abort(), 18_000)
  try {
    const response = await fetch('/api/billing/status?sync=1', { cache: 'no-store', signal: controller.signal })
    if (!response.ok) throw new Error('STATUS_UNAVAILABLE')
    const payload = await response.json() as { active?: boolean }
    return payload.active === true
  } finally {
    window.clearTimeout(timeout)
  }
}

export function PaymentStatusBanner({ initialState, active, sandboxAsaas = false }: { initialState?: string; active: boolean; sandboxAsaas?: boolean }) {
  const router = useRouter()
  const successUrl = sandboxAsaas ? '/dashboard/assinatura?sandbox=asaas&payment=success' : '/dashboard/assinatura?payment=success'
  const requestedState = (['pending', 'success', 'failure'].includes(initialState || '') ? initialState : undefined) as PaymentState | undefined
  const state = requestedState === 'success' && !active ? 'pending' : requestedState
  const [timedOut, setTimedOut] = useState(false)
  const [checking, setChecking] = useState(false)
  const [checkMessage, setCheckMessage] = useState('')

  const manual = useRef<AbortController | null>(null)

  async function refreshStatus() {
    if (manual.current) return
    const controller = new AbortController()
    manual.current = controller
    setChecking(true)
    setCheckMessage('')
    try {
      const confirmed = await readPaymentStatus(controller)
      if (manual.current !== controller) return
      if (confirmed) {
        router.replace(successUrl)
        router.refresh()
      } else {
        setCheckMessage('O pagamento ainda não foi confirmado.')
      }
    } catch {
      if (manual.current === controller) setCheckMessage('Não foi possível consultar o status agora. Tente novamente em instantes.')
    } finally {
      if (manual.current === controller) {
        manual.current = null
        setChecking(false)
      }
    }
  }

  useEffect(() => () => {
    const pending = manual.current
    manual.current = null
    pending?.abort()
  }, [state, active])

  useEffect(() => {
    if (state !== 'pending' || active) return
    let stopped = false
    let timer: number | undefined
    let pending: AbortController | null = null
    const stop = () => {
      stopped = true
      if (timer !== undefined) window.clearTimeout(timer)
      pending?.abort()
    }
    const deadline = window.setTimeout(() => {
      stop()
      setTimedOut(true)
    }, 120_000)
    const check = async (): Promise<void> => {
      pending = new AbortController()
      try {
        if (await readPaymentStatus(pending) && !stopped) {
          window.clearTimeout(deadline)
          stop()
          router.replace(successUrl)
          router.refresh()
          return
        }
      } catch {
        // Temporary failures retry until the overall wait budget is exhausted.
      }
      if (!stopped) timer = window.setTimeout(() => void check(), 3_000)
    }
    const initial = window.setTimeout(() => {
      setTimedOut(false)
      setChecking(false)
      setCheckMessage('')
      void check()
    }, 0)
    return () => {
      window.clearTimeout(initial)
      window.clearTimeout(deadline)
      stop()
    }
  }, [active, router, state, successUrl])

  if (!state) return null
  if (state === 'success' || (state === 'pending' && active)) {
    return <div role="status" className="brand-status-ok mt-6 flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-current" /><div><p className="font-black">Seu plano Pro está ativo.</p><Link href="/dashboard" className="mt-2 inline-flex font-bold text-current underline">Ir para o dashboard</Link></div></div>
  }
  if (state === 'failure') {
    return <div role="alert" className="brand-status-error mt-6 flex items-start gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-current" /><div><p className="font-black">O pagamento não foi concluído.</p><p className="mt-1 text-sm">{sandboxAsaas ? 'A sessão de teste foi encerrada. Você pode iniciar outra simulação.' : 'Tente novamente ou escolha outra forma de pagamento na Nuvemshop.'}</p></div></div>
  }
  return <div className="brand-status-warning mt-6 flex items-start gap-3"><LoaderCircle className={`mt-0.5 h-5 w-5 shrink-0 text-current ${!timedOut ? 'animate-spin' : ''}`} /><div className="flex-1"><p role="status" className="font-black">Aguardando confirmação do pagamento...</p><p className="mt-1 text-sm">{sandboxAsaas ? 'Conclua a simulação na aba Asaas Sandbox. O acesso de teste só será liberado após confirmação.' : 'Conclua a compra na aba da Avanço Concursos e volte para cá. O plano será ativado somente depois da confirmação da Nuvemshop.'}</p>{timedOut && <><p className="mt-2 text-sm font-bold">A confirmação está demorando, mas o processamento continuará em segundo plano.</p><button type="button" onClick={() => void refreshStatus()} disabled={checking} className="brand-cta brand-secondary mt-3 gap-2"><RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />Verificar novamente</button><p role="status" className="mt-2 text-sm">{checkMessage}</p></>}</div></div>
}
