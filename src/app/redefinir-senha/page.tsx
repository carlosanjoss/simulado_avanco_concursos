'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { AccessHeading, PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
import Link from 'next/link'
import { PasswordField } from '@/components/auth/PasswordField'

export default function ResetPasswordPage() {
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)
  const [mismatch, setMismatch] = useState(false)
  const confirmationRef = useRef<HTMLInputElement>(null)
  const successRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') || '')
    setReady(true)
  }, [])
  useEffect(() => {
    if (message) successRef.current?.focus()
  }, [message])
  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setMismatch(false)
    if (password !== confirm) {
      setMismatch(true)
      setError('As senhas não coincidem.')
      confirmationRef.current?.focus()
      return
    }
    setLoading(true)
    try {
      const response = await fetch('/api/auth/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error)
      setMessage('Senha alterada. Todas as sessões anteriores foram encerradas.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível redefinir a senha.') } finally { setLoading(false) }
  }
  return (
    <PublicAccessFrame variant="recovery">
      <AccessHeading title="Criar nova senha" />
      {message ? (
        <div className="account-state">
          <p className="account-feedback" ref={successRef} tabIndex={-1}>{message}</p>
          <Link href="/sign-in" className="account-action">Entrar</Link>
        </div>
      ) : !ready ? <p role="status" className="account-help">Carregando o link de recuperação…</p> : !token ? (
        <div className="account-state">
          <p className="account-feedback account-feedback--error">Este link de recuperação está incompleto.</p>
          <Link href="/esqueci-senha" className="account-action">Solicitar novo link</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="account-form" aria-busy={loading}>
          {error && <p id="reset-error" role="alert" className="account-feedback account-feedback--error">{error}</p>}
          <PasswordField id="reset-password" label="Nova senha" hint="Use pelo menos 8 caracteres." minLength={8} maxLength={200} required autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <PasswordField id="reset-confirmation" label="Confirmar nova senha" inputRef={confirmationRef} minLength={8} required autoComplete="new-password" value={confirm} onChange={(event) => {
            setConfirm(event.target.value)
            if (mismatch) { setMismatch(false); setError('') }
          }} aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'reset-error' : undefined} />
          <button type="submit" disabled={loading || !token} className="account-action">{loading ? 'Salvando…' : 'Salvar nova senha'}</button>
          {error && !mismatch && <Link href="/esqueci-senha" className="account-link">Solicitar novo link</Link>}
        </form>
      )}
    </PublicAccessFrame>
  )
}
