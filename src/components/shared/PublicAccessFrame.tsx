import Link from 'next/link'
import type { ReactNode } from 'react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'
import './access-specific.css'

const copy = {
  enter: ['De volta aos seus estudos', 'Entre para abrir seus materiais, retomar uma prova ou consultar o histórico.'],
  signup: ['Estude a partir do seu material.', 'A conta grátis permite criar 2 simulados por mês com PDFs que você já usa para estudar.'],
  recovery: ['Esqueceu a senha?', 'Use o e-mail do cadastro para pedir um link de recuperação.'],
  verify: ['Ative sua conta por e-mail', 'Abra o link que enviamos. Se não encontrar a mensagem, confira a caixa de spam.'],
} as const

export function PublicAccessFrame({ variant, children }: { variant: keyof typeof copy; children: ReactNode }) {
  const [headline, description] = copy[variant]
  return (
    <main className="account-page">
      <p className="storefront-strip">Avanço Concursos · Área de simulados</p>
      <header className="account-top storefront-header">
        <Link href="/" className="account-home"><BrandLogo light /></Link>
        <ThemeToggle />
      </header>
      <div className="account-layout">
        <div className="account-content">{children}</div>
        <aside className="account-editorial">
          <p className="account-editorial-title">{headline}</p>
          <p>{description}</p>
        </aside>
      </div>
    </main>
  )
}

export function AccessHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="account-heading">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  )
}
