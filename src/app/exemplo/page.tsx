import type { Metadata } from 'next'
import Link from 'next/link'
import { QuizExample } from '@/components/shared/QuizExample'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

export const metadata: Metadata = { title: 'Simulado de exemplo | Avanço Simulados' }

export default function ExamplePage() {
  return (
    <main className="brand-page sample-page">
      <header className="brand-top">
        <div className="brand-wrap brand-header">
          <Link href="/" aria-label="Página inicial"><BrandLogo /></Link>
          <ThemeToggle />
        </div>
      </header>
      <div className="brand-wrap brand-section brand-grid sample-canvas">
        <section>
          <p className="brand-kicker">EXPERIMENTE SEM CADASTRO</p>
          <h1 className="brand-section-title">Simulado de exemplo</h1>
          <p className="brand-lead">Experimente uma questão com explicação e um trecho de um material fictício. A demonstração não salva a sua resposta.</p>
          <Link href="/" className="brand-link mt-4 inline-flex min-h-11 items-center">Voltar ao início</Link>
        </section>
        <QuizExample afterFeedback={<Link href="/sign-up" className="brand-link inline-flex min-h-11 items-center">Criar conta grátis</Link>} />
      </div>
    </main>
  )
}
