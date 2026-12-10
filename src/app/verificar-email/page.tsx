'use client'

import { useEffect, useState } from 'react'
import { AccessHeading, PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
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
      <AccessHeading title="Verificação de e-mail" />
      <div className="account-state">
        <p role="status" className={status === 'loading' ? 'account-help' : status === 'error' ? 'account-feedback account-feedback--error' : 'account-feedback'}>{message}</p>
        {status === 'success' && <Link href="/sign-in" className="account-action">Entrar</Link>}
        {status === 'error' && <Link href="/sign-in" className="account-link">Voltar ao login para reenviar a confirmação</Link>}
      </div>
    </PublicAccessFrame>
  )
}
