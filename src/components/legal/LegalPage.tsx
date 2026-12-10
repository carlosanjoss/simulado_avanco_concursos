import Link from 'next/link'
import { Children, cloneElement, isValidElement, type ReactNode } from 'react'
import { FileText } from 'lucide-react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

export function LegalPage({ document, title, updatedAt, children }: { document: 'termos' | 'privacidade'; title: string; updatedAt: string; children: React.ReactNode }) {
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
        <div className="[grid-column:1/-1] border-b border-[var(--av-line)] pb-5">
          <p className="brand-kicker">Documentos do Avanço</p>
          <h1 className="brand-section-title mb-3">{title}</h1>
          <p className="brand-muted flex items-center gap-2 text-base"><FileText aria-hidden="true" className="h-4 w-4 shrink-0" />Última atualização: {updatedAt}</p>
        </div>
        <details className="brand-card !p-3 min-[900px]:hidden">
          <summary className="min-h-11 cursor-pointer py-2 font-bold">Nesta página</summary>
          <DocumentIndex sections={sections} active={document} />
        </details>
        <nav className="legal-index hidden min-[900px]:block" aria-label="Nesta página">
          <p className="brand-kicker">Neste documento</p>
          <DocumentIndex sections={sections} active={document} inverse />
        </nav>
        <article className="brand-card legal-paper !border-t-[var(--av-line)] !p-5 sm:!p-10">
          <div className="legal-content divide-y divide-[var(--av-line)] [overflow-wrap:anywhere]">
            {sections.length ? sections.map(section => section.content) : children}
          </div>
        </article>
      </main>
    </div>
  )
}

function DocumentIndex({ sections, active, inverse = false }: { sections: { id: string; title: string }[]; active: 'termos' | 'privacidade'; inverse?: boolean }) {
  return <>
    <ol className="mb-3 space-y-1">{sections.map(section => <li key={section.id}><a className="inline-flex min-h-11 items-center py-1 text-base hover:underline" href={'#' + section.id}>{section.title}</a></li>)}</ol>
    <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--av-line)] pt-3 text-base">
      <Link href="/termos" aria-current={active === 'termos' ? 'page' : undefined} className={inverse ? 'font-bold underline' : 'brand-link'}>Termos de Uso</Link>
      <Link href="/privacidade" aria-current={active === 'privacidade' ? 'page' : undefined} className={inverse ? 'font-bold underline' : 'brand-link'}>Política de Privacidade</Link>
    </div>
  </>
}

export function LegalSection({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-5 py-5 sm:py-6">
      <h2 className="brand-heading mb-3 text-xl font-extrabold">{title}</h2>
      <div className="brand-muted space-y-3 text-base leading-7 sm:text-lg">{children}</div>
    </section>
  )
}
