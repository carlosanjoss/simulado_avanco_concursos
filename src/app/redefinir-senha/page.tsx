'use client'

import { FormEvent, useEffect, useState } from 'react'
import { PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
import Link from 'next/link'

export default function ResetPasswordPage() {
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => setToken(new URLSearchParams(window.location.search).get('token') || ''), [])
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('')
    if (password !== confirm) return setError('As senhas não coincidem.')
    setLoading(true)
    try {
      const response = await fetch('/api/auth/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error)
      setMessage('Senha alterada. Todas as sessões anteriores foram encerradas.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível redefinir a senha.') } finally { setLoading(false) }
  }
  return (
    <PublicAccessFrame variant="recovery">
      <section className="brand-card w-full max-w-md !p-6 sm:!p-8" aria-labelledby="reset-title">

        <p className="brand-kicker mt-6">ACESSO À CONTA</p>
        <h1 id="reset-title" className="brand-section-title">Criar nova senha</h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {error && <p role="alert" className="brand-feedback" data-correct="false">{error}</p>}
          {message ? <>
            <p role="status" className="brand-feedback">{message}</p>
            <Link href="/sign-in" className="brand-cta w-full">Entrar</Link>
          </> : <>
            <div>
              <label htmlFor="reset-password" className="mb-2 block text-sm font-bold">Nova senha</label>
              <input id="reset-password" type="password" minLength={8} maxLength={200} required autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nova senha (mínimo de 8 caracteres)" className="min-h-11 w-full rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-2 text-[var(--av-ink)]" />
            </div>
            <div>
              <label htmlFor="reset-confirmation" className="mb-2 block text-sm font-bold">Confirmar nova senha</label>
              <input id="reset-confirmation" type="password" minLength={8} required autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Confirmar nova senha" className="min-h-11 w-full rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-2 text-[var(--av-ink)]" />
            </div>
            <button disabled={loading || !token} className="brand-cta w-full">{loading ? 'Salvando...' : 'Salvar nova senha'}</button>
          </>}
        </form>
      </section>
    </PublicAccessFrame>
  )
}
