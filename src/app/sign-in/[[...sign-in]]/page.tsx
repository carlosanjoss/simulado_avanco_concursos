'use client'

import { PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
import Link from 'next/link'
import { SignInForm } from '@/components/auth/SignInForm'

function safeRedirect(): string {
  if (typeof window === 'undefined') return '/dashboard'
  const target = new URLSearchParams(window.location.search).get('redirect')
  // Só aceita caminhos internos (evita open redirect)
  if (target && target.startsWith('/') && !target.startsWith('//')) return target
  return '/dashboard'
}

export default function SignInPage() {
  return (
    <PublicAccessFrame variant="enter">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">

          <h1 className="text-3xl font-extrabold tracking-tight">Entrar</h1>
          <p className="text-slate-600 mt-2">Acesse sua conta para continuar</p>
        </div>

        <div className="brand-card !p-8"><SignInForm onSuccess={() => { window.location.href = safeRedirect() }} autoFocus /></div>

      </div>
    </PublicAccessFrame>
  )
}
