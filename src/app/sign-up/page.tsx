'use client'

import { useEffect, useRef, useState } from 'react'
import { AccessHeading, PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
import Link from 'next/link'
import { ResendVerificationButton } from '@/components/auth/ResendVerificationButton'
import { PasswordField } from '@/components/auth/PasswordField'
import { useRouter } from 'next/navigation'

export default function SignUpPage() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [invalidField, setInvalidField] = useState<'password' | 'confirm'>()
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const verificationRef = useRef<HTMLHeadingElement>(null)
  const [loading, setLoading] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [verificationPending, setVerificationPending] = useState(false)
  const [verificationEmailSent, setVerificationEmailSent] = useState(true)

  // Lê o token direto da URL (sem useSearchParams) para a página renderizar completa no primeiro paint
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('token') || ''
    setToken(fromUrl)
  }, [])

  useEffect(() => {
    if (verificationPending) verificationRef.current?.focus()
  }, [verificationPending])

  function validationError(field: 'password' | 'confirm', text: string) {
    setInvalidField(field)
    setError(text)
    const target = field === 'password' ? passwordRef : confirmRef
    target.current?.focus()
  }

  function clearFieldError(field: 'password' | 'confirm') {
    if (invalidField !== field) return
    setInvalidField(undefined)
    setError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setInvalidField(undefined)

    if (password.length < 8) {
      validationError('password', 'A senha deve ter pelo menos 8 caracteres.')
      return
    }
    if (new TextEncoder().encode(password).length > 72) {
      validationError('password', 'A senha deve ter no máximo 72 bytes. Acentos e emojis podem ocupar mais de um byte.')
      return
    }
    if (password !== confirm) {
      validationError('confirm', 'As senhas não coincidem.')
      return
    }

    setLoading(true)

    try {
      const query = new URLSearchParams(window.location.search)
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name, token: query.get('token') || undefined, bootstrapToken: query.get('bootstrap') || undefined, termsAccepted }),
      })

      const data = await res.json()

      if (res.ok) {
        if (data.verificationRequired) {
          setVerificationEmailSent(data.emailSent === true)
          setVerificationPending(true)
          return
        }
        // Navegação completa: garante que o AuthProvider releia o cookie e hidrate o dashboard
        router.push('/dashboard')
        router.refresh()
      } else {
        setError(data.error || 'Não foi possível concluir o cadastro.')
      }
    } catch {
      setError('Erro ao conectar. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <PublicAccessFrame variant="signup">
      <AccessHeading title="Criar sua conta">{verificationPending ? undefined : 'O cadastro é gratuito. Você vai precisar confirmar seu e-mail.'}</AccessHeading>

      {verificationPending ? (
        <section className="account-state" aria-labelledby="signup-next">
          <h2 id="signup-next" ref={verificationRef} tabIndex={-1}>{verificationEmailSent ? 'Confira seu e-mail' : 'Conta criada, mas o e-mail não foi enviado'}</h2>
          <p className="account-help">
            {verificationEmailSent
              ? <>Enviamos um link de confirmação para <strong>{email}</strong>. Confira também o spam.</>
              : <>Não conseguimos enviar o link para <strong>{email}</strong>. Sua conta continua aguardando confirmação.</>}
          </p>
          <ResendVerificationButton email={email} />
          <Link href="/sign-in" className="account-action">Ir para o login</Link>
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="account-form" aria-busy={loading}>
          {error && <p id="signup-error" role="alert" className="account-feedback account-feedback--error">{error}</p>}
          <div className="account-field">
            <label htmlFor="name">Nome</label>
            <input id="name" type="text" value={name} onChange={(event) => setName(event.target.value)} required autoComplete="name" />
          </div>
          <div className="account-field">
            <label htmlFor="email">E-mail{token ? ' (do convite)' : ''}</label>
            <input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" />
          </div>
          <PasswordField id="password" label="Senha" hint="Use pelo menos 8 caracteres." inputRef={passwordRef} value={password} onChange={(event) => { setPassword(event.target.value); clearFieldError('password') }} required minLength={8} maxLength={72} autoComplete="new-password" aria-invalid={invalidField === 'password' || undefined} aria-describedby={invalidField === 'password' ? 'signup-error' : undefined} />
          <PasswordField id="confirm" label="Confirmar senha" inputRef={confirmRef} value={confirm} onChange={(event) => { setConfirm(event.target.value); clearFieldError('confirm') }} required maxLength={72} autoComplete="new-password" aria-invalid={invalidField === 'confirm' || undefined} aria-describedby={invalidField === 'confirm' ? 'signup-error' : undefined} />
          <div className="account-consent">
            <label htmlFor="legal-consent"><input id="legal-consent" type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} required /> <span>Li e aceito os Termos de Uso e a Política de Privacidade.</span></label>
            <div className="account-terms">
              <Link href="/termos" target="_blank" rel="noopener noreferrer" className="account-link">Termos de Uso</Link>
              <Link href="/privacidade" target="_blank" rel="noopener noreferrer" className="account-link">Política de Privacidade</Link>
            </div>
          </div>
          <button type="submit" disabled={loading || !termsAccepted} className="account-action">{loading ? 'Criando conta…' : 'Criar conta'}</button>
        </form>
      )}
      <p className="account-bottom">Já tem conta? <Link href="/sign-in" className="account-link">Entrar</Link></p>
    </PublicAccessFrame>
  )
}
