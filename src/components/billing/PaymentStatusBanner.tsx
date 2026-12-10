'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react'

type PaymentState = 'pending' | 'success' | 'failure'

export function PaymentStatusBanner({ initialState, active }: { initialState?: string; active: boolean }) {
  const router = useRouter()
  const requestedState = (['pending', 'success', 'failure'].includes(initialState || '') ? initialState : undefined) as PaymentState | undefined
  const state = requestedState === 'success' && !active ? 'pending' : requestedState
  const [timedOut, setTimedOut] = useState(false)
  const [checking, setChecking] = useState(false)
  const [checkMessage, setCheckMessage] = useState('')

  async function refreshStatus() {
    setChecking(true)
    setCheckMessage('')
    try {
      const response = await fetch('/api/billing/status?sync=1', { cache: 'no-store' })
      if (!response.ok) throw new Error('STATUS_UNAVAILABLE')
      const payload = await response.json() as { active?: boolean }
      if (payload.active) {
        router.replace('/dashboard/assinatura?payment=success')
        router.refresh()
        return true
      }
      setCheckMessage('O pagamento ainda não foi confirmado.')
      return false
    } catch {
      setCheckMessage('Não foi possível consultar o status agora. Tente novamente em instantes.')
      return false
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (state !== 'pending' || active) return
    let checks = 0
    let stopped = false
    let timer: number | undefined
    const check = async (): Promise<void> => {
      checks += 1
      try {
        const response = await fetch('/api/billing/status?sync=1', { cache: 'no-store' })
        if (!response.ok) throw new Error('STATUS_UNAVAILABLE')
        const payload = await response.json() as { active?: boolean }
        if (payload.active && !stopped) {
          stopped = true
          router.replace('/dashboard/assinatura?payment=success')
          router.refresh()
          return
        }
      } catch {
        // O próximo ciclo repete a consulta sem interromper a tela.
      }
      if (stopped) return
      if (checks >= 40) {
        setTimedOut(true)
        return
      }
      timer = window.setTimeout(() => void check(), 3_000)
    }
    void check()
    return () => {
      stopped = true
      if (timer) window.clearTimeout(timer)
    }
  }, [active, router, state])

  if (!state) return null
  if (state === 'success' || (state === 'pending' && active)) {
    return <div role="status" className="brand-status-ok mt-6 flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-current" /><div><p className="font-black">Seu plano Pro está ativo.</p><Link href="/dashboard" className="mt-2 inline-flex font-bold text-current underline">Ir para o dashboard</Link></div></div>
  }
  if (state === 'failure') {
    return <div role="alert" className="brand-status-error mt-6 flex items-start gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-current" /><div><p className="font-black">O pagamento não foi concluído.</p><p className="mt-1 text-sm">Tente novamente ou escolha outra forma de pagamento na Nuvemshop.</p></div></div>
  }
  return <div className="brand-status-warning mt-6 flex items-start gap-3"><LoaderCircle className={`mt-0.5 h-5 w-5 shrink-0 text-current ${!timedOut ? 'animate-spin' : ''}`} /><div className="flex-1"><p role="status" className="font-black">Aguardando confirmação do pagamento...</p><p className="mt-1 text-sm">Conclua a compra na aba da Avanço Concursos e volte para cá. O plano será ativado somente depois da confirmação da Nuvemshop.</p>{timedOut && <><p className="mt-2 text-sm font-bold">A confirmação está demorando, mas o processamento continuará em segundo plano.</p><button type="button" onClick={() => void refreshStatus()} disabled={checking} className="brand-cta brand-secondary mt-3 gap-2"><RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />Verificar novamente</button><p role="status" className="mt-2 text-sm">{checkMessage}</p></>}</div></div>
}
