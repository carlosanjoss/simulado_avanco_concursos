'use client'

import { AccessHeading, PublicAccessFrame } from '@/components/shared/PublicAccessFrame'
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
      <AccessHeading title="Entrar">Use o e-mail e a senha da sua conta.</AccessHeading>
      <SignInForm onSuccess={() => { window.location.href = safeRedirect() }} />
    </PublicAccessFrame>
  )
}
