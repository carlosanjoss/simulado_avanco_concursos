import Link from 'next/link'
import './public-storefront.css'
import { ShieldCheck } from 'lucide-react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { PRO_MONTHLY_QUIZ_LIMIT } from '@/lib/plans'
import { ThemeToggle } from '@/components/ThemeToggle'


const comparison = [
  ['Gerações por mês', '2', String(PRO_MONTHLY_QUIZ_LIMIT)],
  ['Questões por simulado', 'Até 20', 'Até 50'],
  ['Dificuldade configurável', 'Incluída', 'Incluída'],
  ['Materiais por simulado', '1', 'Vários'],
  ['Biblioteca de materiais', 'Até 3 ativos', 'Incluída'],
  ['Histórico e desempenho', 'Histórico básico', 'Relatórios avançados'],
  ['OCR para PDFs digitalizados', 'Não incluído', 'Incluído'],
  ['Editor e regeneração de questões', 'Não incluídos', 'Incluídos'],
  ['Plano de estudos sincronizado', 'Não incluído', 'Incluído'],
  ['Caderno de erros e revisão espaçada', 'Não incluídos', 'Incluídos'],
  ['Banco privado de questões', 'Não incluído', 'Incluído'],
] as const

export default function PricingPage() {
  return <div className="brand-page pricing-page">
    <header className="brand-top storefront-header">
      <p className="storefront-strip">Avanço Concursos · Área de simulados</p>
      <div className="brand-wrap brand-header">
        <Link href="/" aria-label="Voltar para a página inicial"><BrandLogo light /></Link>
        <div className="brand-header-actions">
          <ThemeToggle />
          <Link href="/" className="brand-link hidden sm:inline-flex sm:px-3">Início</Link>
          <Link href="/sign-in" className="brand-cta brand-secondary">Entrar</Link>
        </div>
      </div>
    </header>

    <main>
      <section className="brand-wrap brand-section storefront-pricing-intro !pb-6" aria-labelledby="pricing-title">
        <div className="max-w-3xl">
          <p className="brand-kicker">PLANOS PARA CONCURSOS</p>
          <h1 id="pricing-title" className="brand-section-title">Escolha seu plano</h1>
          <p className="brand-lead !max-w-2xl">Crie seus primeiros simulados com o plano Grátis. As assinaturas Pro ainda não estão abertas.</p>
        </div>
      </section>

      <section className="brand-wrap pb-10" aria-labelledby="comparar-planos">
        <h2 id="comparar-planos" className="mb-3 text-xl font-extrabold">Compare os recursos</h2>
        <article className="brand-card !overflow-hidden !p-0 !shadow-none">
          <table className="w-full table-fixed border-collapse text-left text-sm sm:text-base">
            <caption className="sr-only">Recursos incluídos nos planos Grátis e Pro</caption>
            <thead className="bg-[var(--av-soft)]">
              <tr>
                <th scope="col" className="w-[42%] p-2.5 sm:p-4">Recurso</th>
                <th scope="col" className="p-2.5 sm:p-4"><h3>Grátis</h3><span className="brand-muted font-normal">R$ 0</span></th>
                <th scope="col" className="p-2.5 sm:p-4"><h3>Pro</h3><span className="brand-muted font-normal">Contratação em breve</span></th>
              </tr>
            </thead>
            <tbody>
              {comparison.map(([label, free, pro]) => (
                <tr key={label} className="border-t border-[var(--av-line)] align-top">
                  <th scope="row" className="p-2.5 font-semibold sm:p-4">{label}</th>
                  <td className="brand-muted break-words p-2.5 sm:p-4">{free}</td>
                  <td className="break-words p-2.5 sm:p-4">{pro}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--av-line)] p-4">
            <Link href="/sign-up" className="brand-cta">Criar conta grátis</Link>
            <Link href="/exemplo" className="brand-link inline-flex min-h-11 items-center">Ver simulado de exemplo</Link>
            <p role="status" className="brand-muted basis-full text-sm">Novas assinaturas ainda não estão disponíveis.</p>
          </div>
        </article>
      </section>

      <section className="brand-wrap pb-16">
        <div className="brand-card !shadow-none">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--av-soft)] text-[var(--av-blue)]"><ShieldCheck className="h-6 w-6" /></span>
            <div>
              <h2 className="text-xl font-black">Como vai funcionar o pagamento?</h2>
              <div className="brand-muted mt-4 grid gap-4 text-base leading-relaxed sm:grid-cols-3">
                <p><strong className="block text-[var(--av-ink)]">1. Confirme o plano</strong>Quando as vendas abrirem, revise o período e o valor antes de pagar.</p>
                <p><strong className="block text-[var(--av-ink)]">2. Pague com segurança</strong>O pagamento será feito no checkout seguro do Asaas.</p>
                <p><strong className="block text-[var(--av-ink)]">3. Receba o acesso</strong>O Pro será liberado na sua conta após a confirmação da cobrança.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>
}
