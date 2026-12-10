'use client'

import Link from 'next/link'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { SignInForm } from '@/components/auth/SignInForm'
import { ThemeToggle } from '@/components/ThemeToggle'

function safeRedirect(): string {
  if (typeof window === 'undefined') return '/dashboard'
  const target = new URLSearchParams(window.location.search).get('redirect')
  // Só aceita caminhos internos (evita open redirect)
  if (target && target.startsWith('/') && !target.startsWith('//')) return target
  return '/dashboard'
}

export default function SignInPage() {
  return (
    <main className="brand-page relative flex items-center justify-center p-4">
      <div className="absolute right-5 top-5"><ThemeToggle /></div>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-block mb-6"><BrandLogo /></Link>
          <h1 className="text-3xl font-extrabold tracking-tight">Entrar</h1>
          <p className="text-slate-600 mt-2">Acesse sua conta para continuar</p>
        </div>

        <div className="brand-card !p-8"><SignInForm onSuccess={() => { window.location.href = safeRedirect() }} autoFocus /></div>

      </div>
    </main>
  )
}
