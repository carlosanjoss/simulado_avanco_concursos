import Link from 'next/link'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { FREE_MONTHLY_QUIZ_LIMIT, PRO_MONTHLY_QUIZ_LIMIT } from '@/lib/plans'
import { ThemeToggle } from '@/components/ThemeToggle'


const comparison = [
  ['Gerações por mês', String(FREE_MONTHLY_QUIZ_LIMIT), String(PRO_MONTHLY_QUIZ_LIMIT)],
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
          <h1 id="pricing-title" className="brand-section-title">Escolha seu plano</h1>
          <p className="brand-lead !max-w-2xl">O plano Grátis inclui {FREE_MONTHLY_QUIZ_LIMIT} simulados por mês. Veja o que cada plano oferece.</p>
        </div>
      </section>

      <section className="brand-wrap pb-10" aria-labelledby="comparar-planos">
        <h2 id="comparar-planos" className="mb-3 text-xl font-extrabold">Compare os recursos</h2>
        <div className="overflow-hidden border-y border-[var(--av-line)] bg-[var(--av-surface)]">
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
        </div>
      </section>

      <section className="brand-wrap pb-14" aria-labelledby="pricing-payment">
        <div className="border-t border-[var(--av-line)] pt-5">
          <h2 id="pricing-payment" className="text-lg font-extrabold">Como vai funcionar o pagamento?</h2>
          <p className="brand-muted mt-2 max-w-2xl text-base leading-relaxed"><span>O pagamento será feito no checkout seguro do Asaas.</span> Quando as assinaturas abrirem, você poderá conferir o valor e o período antes de pagar. O Pro é liberado após a confirmação.</p>
        </div>
      </section>
    </main>
  </div>
}
