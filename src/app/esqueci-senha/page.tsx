'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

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
    <main className="brand-page grid place-items-center px-4 py-12">
      <div className="absolute right-4 top-4"><ThemeToggle /></div>
      <section className="brand-card w-full max-w-md !p-6 sm:!p-8" aria-labelledby="recovery-title">
        <Link href="/" aria-label="Página inicial"><BrandLogo /></Link>
        <p className="brand-kicker mt-6">ACESSO À CONTA</p>
        <h1 id="recovery-title" className="brand-section-title">Recuperar senha</h1>
        <p className="brand-muted mt-3">Enviaremos um link válido por uma hora.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {message && <p role="status" className="brand-feedback">{message}</p>}
          <div>
            <label htmlFor="recovery-email" className="mb-2 block text-sm font-bold">E-mail</label>
            <input id="recovery-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-11 w-full rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-2 text-[var(--av-ink)]" />
          </div>
          <button disabled={loading || !ready} className="brand-cta w-full">{loading ? 'Enviando...' : 'Enviar instruções'}</button>
          <Link href="/sign-in" className="brand-link inline-flex min-h-11 items-center">Voltar ao login</Link>
        </form>
      </section>
    </main>
  )
}
