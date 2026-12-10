'use client'

import { FormEvent, useEffect, useState } from 'react'
import { AccessHeading, PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
import Link from 'next/link'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true)
    try {
      const response = await fetch('/api/auth/forgot-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      const data = await response.json()
      setMessage(data.message || 'Se a conta existir, enviaremos as instruções por e-mail.')
    } catch {
      setMessage('Se a conta existir, enviaremos as instruções por e-mail.')
    } finally { setLoading(false) }
  }
  return (
    <PublicAccessFrame variant="recovery">
      <AccessHeading title="Recuperar senha">Informe o e-mail da sua conta. O link de recuperação vale por uma hora.</AccessHeading>
      <form onSubmit={submit} className="account-form" aria-busy={loading}>
        {message && <p role="status" className="account-feedback">{message}</p>}
        <div className="account-field">
          <label htmlFor="recovery-email">E-mail</label>
          <input id="recovery-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <button type="submit" disabled={loading || !ready} className="account-action">{loading ? 'Enviando…' : 'Enviar instruções'}</button>
      </form>
      <div className="account-bottom"><Link href="/sign-in" className="account-link">Voltar ao login</Link></div>
    </PublicAccessFrame>
  )
}
