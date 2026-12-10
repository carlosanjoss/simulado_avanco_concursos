'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ResendVerificationButton } from '@/components/auth/ResendVerificationButton'
import { PasswordField } from '@/components/auth/PasswordField'

export function SignInForm({ onSuccess, autoFocus = false }: { onSuccess: () => void | Promise<void>; autoFocus?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [needsVerification, setNeedsVerification] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setNeedsVerification(false)
    setLoading(true)
    try {
      const response = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(data.error || 'Credenciais inválidas')
        setNeedsVerification(data.code === 'EMAIL_NOT_VERIFIED')
        return
      }
      await onSuccess()
    } catch {
      setError('Erro ao conectar. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="account-form" aria-busy={loading}>
      {error && <p role="alert" className="account-feedback account-feedback--error">{error}</p>}
      {needsVerification && <ResendVerificationButton email={email} />}
      <div className="account-field">
        <label htmlFor="login-email">E-mail</label>
        <input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" autoFocus={autoFocus} />
      </div>
      <PasswordField id="login-password" label="Senha" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" />
      <Link href="/esqueci-senha" className="account-link">Esqueci minha senha</Link>
      <button type="submit" disabled={loading} className="account-action">{loading ? 'Entrando…' : 'Entrar'}</button>
      <p className="account-bottom">Ainda não tem uma conta? <Link href="/sign-up" className="account-link">Criar conta grátis</Link></p>
    </form>
  )
}
