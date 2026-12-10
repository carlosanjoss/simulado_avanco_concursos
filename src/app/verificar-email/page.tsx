'use client'

import { useEffect, useState } from 'react'
import { PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
import Link from 'next/link'

export default function VerifyEmailPage() {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [message, setMessage] = useState('Confirmando seu endereço...')
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token') || ''
    fetch('/api/auth/verify-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (response) => ({ ok: response.ok, data: await response.json() }))
      .then(({ ok, data }) => { setStatus(ok ? 'success' : 'error'); setMessage(ok ? 'E-mail confirmado. Sua conta está pronta.' : data.error || 'Não foi possível confirmar o e-mail.') })
      .catch(() => { setStatus('error'); setMessage('Não foi possível confirmar o e-mail.') })
  }, [])
  return (
    <PublicAccessFrame variant="verify">
      <section className="brand-card w-full max-w-md !p-6 sm:!p-8" aria-labelledby="verification-title">

        <p className="brand-kicker mt-6">ACESSO À CONTA</p>
        <h1 id="verification-title" className="brand-section-title">Verificação de e-mail</h1>
        <p role="status" aria-live="polite" className={status === 'loading' ? 'brand-muted mt-4' : 'brand-feedback mt-4'} data-correct={status !== 'error'}>{message}</p>
        {status === 'success' && <Link href="/sign-in" className="brand-cta mt-4">Entrar</Link>}
      </section>
    </PublicAccessFrame>
  )
}
