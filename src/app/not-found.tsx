import Link from 'next/link'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

export default function NotFound() {
  return (
    <main className="brand-page missing-page grid place-items-center px-4 py-12">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6"><ThemeToggle /></div>
      <section className="brand-card missing-sheet w-full max-w-2xl !p-6 sm:!p-10">
        <Link href="/" aria-label="Página inicial"><BrandLogo /></Link>
        <p className="brand-kicker mt-6">ERRO 404</p>
        <h1 className="brand-section-title">Página não encontrada</h1>
        <p className="brand-muted mt-4">O endereço pode ter mudado ou não existe.</p>
        <Link href="/" className="brand-cta mt-6">Voltar para o início</Link>
      </section>
    </main>
  )
}
