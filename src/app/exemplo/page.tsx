import type { Metadata } from 'next'
import Link from 'next/link'
import { QuizExample } from '@/components/shared/QuizExample'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

export const metadata: Metadata = { title: 'Simulado de exemplo | Avanço Simulados' }

export default function ExamplePage() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900 dark:bg-[#071120] dark:text-slate-100">
      <div className="mx-auto max-w-xl">
        <header className="mb-10 flex items-center justify-between gap-3">
          <Link href="/" aria-label="Página inicial"><BrandLogo /></Link>
          <ThemeToggle />
        </header>
        <h1 className="text-3xl font-black sm:text-4xl">Simulado de exemplo</h1>
        <p className="mb-6 mt-2 leading-relaxed text-slate-600">Experimente uma questão com correção, justificativa e um trecho de um material fictício. Esta demonstração é fixa: não exige conta, não usa IA e não salva sua resposta.</p>
        <QuizExample />
        <p className="mt-6 text-slate-600">Quer usar seu próprio PDF? <Link href="/sign-up" className="font-bold text-blue-800 underline dark:text-[#93c5fd]">Criar conta grátis</Link></p>
      </div>
    </main>
  )
}
