import Link from 'next/link'
import { Children, cloneElement, isValidElement, type ReactNode } from 'react'
import { FileText } from 'lucide-react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

export function LegalPage({ title, updatedAt, children }: { title: string; updatedAt: string; children: React.ReactNode }) {
  const sections = Children.toArray(children).flatMap((child, index) => {
    if (!isValidElement<{ title: string; id?: string }>(child)) return []
    const id = 'secao-' + (index + 1)
    return [{ id, title: child.props.title, content: cloneElement(child, { id }) }]
  })
  return (
    <div className="brand-page legal-page">
      <header className="brand-top">
        <div className="brand-wrap brand-header">
          <Link href="/" aria-label="Página inicial"><BrandLogo /></Link>
          <div className="brand-header-actions">
            <ThemeToggle />
            <Link href="/" className="brand-cta brand-secondary">Voltar ao início</Link>
          </div>
        </div>
      </header>
      <main className="brand-wrap brand-section legal-layout">
        <nav className="legal-index" aria-label="Nesta página">
          <p className="brand-kicker">Neste documento</p>
          <ol>{sections.map(section => <li key={section.id}><a href={'#' + section.id}>{section.title}</a></li>)}</ol>
          <div><Link href="/termos" className="brand-link">Termos de Uso</Link><Link href="/privacidade" className="brand-link">Política de Privacidade</Link></div>
        </nav>
        <article className="brand-card legal-paper !p-5 sm:!p-10">
          <div className="border-b border-[var(--av-line)] pb-6">
            <p className="brand-kicker">DOCUMENTOS DO AVANÇO</p>
            <h1 className="brand-section-title mb-3">{title}</h1>
            <p className="brand-muted flex items-center gap-2 text-base"><FileText aria-hidden="true" className="h-4 w-4 shrink-0" />Última atualização: {updatedAt}</p>
          </div>
          <div className="legal-content mt-2 divide-y divide-[var(--av-line)] [overflow-wrap:anywhere]">
            {sections.length ? sections.map(section => section.content) : children}
          </div>
        </article>
      </main>
    </div>
  )
}

export function LegalSection({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-5 py-5 sm:py-6">
      <h2 className="brand-heading mb-3 text-xl font-extrabold">{title}</h2>
      <div className="brand-muted space-y-3 text-base leading-7 sm:text-lg">{children}</div>
    </section>
  )
}
