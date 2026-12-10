'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ResendVerificationButton } from '@/components/auth/ResendVerificationButton'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { useRouter } from 'next/navigation'
import { ThemeToggle } from '@/components/ThemeToggle'

export default function SignUpPage() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [verificationPending, setVerificationPending] = useState(false)
  const [verificationEmailSent, setVerificationEmailSent] = useState(true)

  // Lê o token direto da URL (sem useSearchParams) para a página renderizar completa no primeiro paint
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('token') || ''
    setToken(fromUrl)
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('A senha deve ter pelo menos 8 caracteres.')
      return
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('A senha deve ter no máximo 72 bytes. Acentos e emojis podem ocupar mais de um byte.')
      return
    }
    if (password !== confirm) {
      setError('As senhas não coincidem.')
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
    <main className="relative flex min-h-screen items-center justify-center bg-white p-4 dark:bg-[#071120]">
      <div className="absolute right-5 top-5"><ThemeToggle /></div>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-block mb-6"><BrandLogo /></Link>
          <h1 className="text-3xl font-black text-[#06183d]">Criar sua conta</h1>
          <p className="text-slate-600 mt-2">Complete seu cadastro para começar a criar simulados.</p>
        </div>

        {verificationPending ? (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-xl font-black">{verificationEmailSent ? 'Confira seu e-mail' : 'Conta criada, mas o e-mail não foi enviado'}</h2>
            <p className="text-sm text-slate-600">
              {verificationEmailSent
                ? <>Enviamos um link de confirmação para <strong>{email}</strong>. Confira também a caixa de spam.</>
                : <>Não conseguimos enviar o link para <strong>{email}</strong>. Sua conta continua aguardando confirmação.</>}
            </p>
            <ResendVerificationButton email={email} />
            <Link href="/sign-in" className="inline-flex rounded-xl bg-blue-700 px-5 py-3 font-bold text-white">Ir para o login</Link>
          </section>
        ) : <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-5">
          {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>}
          <div>
            <label htmlFor="name" className="block text-sm font-semibold text-slate-700 mb-1.5">Nome</label>
            <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" required autoComplete="name" />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-slate-700 mb-1.5">E-mail{token ? ' (do convite)' : ''}</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" required autoComplete="email" />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-1.5">Senha</label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" required minLength={8} maxLength={72} autoComplete="new-password" />
          </div>

          <div>
            <label htmlFor="confirm" className="block text-sm font-semibold text-slate-700 mb-1.5">Confirmar senha</label>
            <input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" required maxLength={72} autoComplete="new-password" />
          </div>

          <div className="space-y-3 text-sm text-slate-600">
            <p className="flex flex-wrap gap-x-4 gap-y-2">
              <Link href="/termos" target="_blank" rel="noopener noreferrer" className="font-bold text-blue-700 underline">Termos de Uso</Link>
              <Link href="/privacidade" target="_blank" rel="noopener noreferrer" className="font-bold text-blue-700 underline">Política de Privacidade</Link>
            </p>
            <div className="flex items-start gap-3">
              <input id="legal-consent" type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} required className="mt-1" />
              <label htmlFor="legal-consent">Li e aceito os Termos de Uso e a Política de Privacidade.</label>
            </div>
          </div>

          <button type="submit" disabled={loading || !termsAccepted} className="w-full bg-blue-700 hover:bg-blue-800 text-white px-4 py-3.5 rounded-xl font-bold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
            {loading ? 'Criando conta...' : 'Criar conta'}
          </button>
        </form>}

        <p className="text-center text-sm text-slate-600 mt-6">
          Já tem conta? <Link href="/sign-in" className="text-blue-700 font-semibold">Entrar</Link>
        </p>
      </div>
    </main>
  )
}
