import Link from 'next/link'
import { Check, Crown, LockKeyhole, ShieldCheck, Zap } from 'lucide-react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { CheckoutButton } from '@/components/billing/CheckoutButton'
import { getPublicPricing } from '@/lib/plans'
import { ThemeToggle } from '@/components/ThemeToggle'


const freeFeatures = [
  '2 gerações por mês',
  'Até 20 questões por simulado',
  'Dificuldade configurável',
  'Histórico básico de desempenho',
  'Até 3 materiais ativos',
  'Um material por simulado',
]

const proFeatures = [
  'Até 50 questões por simulado',
  'OCR para PDFs digitalizados',
  'Editor e regeneração de questões',
  'Relatórios avançados',
  'Plano de estudos sincronizado',
  'Caderno de erros e revisão espaçada',
  'Múltiplos materiais por simulado',
  'Banco privado das suas questões',
]

export default function PricingPage() {
  const pricing = getPublicPricing()

  return <div className="brand-page pricing-page">
    <header className="brand-top">
      <div className="brand-wrap brand-header">
        <Link href="/" aria-label="Voltar para a página inicial"><BrandLogo /></Link>
        <div className="brand-header-actions">
          <ThemeToggle />
          <Link href="/" className="brand-link hidden sm:inline-flex sm:px-3">Início</Link>
          <Link href="/sign-in" className="brand-cta brand-secondary">Entrar</Link>
        </div>
      </div>
    </header>

    <main>
      <section className="brand-wrap brand-section pricing-intro !pb-6" aria-labelledby="pricing-title">
        <div className="max-w-3xl">
          <p className="brand-kicker">PLANOS PARA CONCURSOS</p>
          <h1 id="pricing-title" className="brand-section-title">Estude no seu ritmo.<br />Avance quando precisar.</h1>
          <p className="brand-lead !max-w-2xl">Comece gratuitamente. Escolha o Pro quando quiser mais gerações, ferramentas inteligentes e uma rotina de estudos completa.</p>
          <div className="brand-muted mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-[var(--av-ok)]" aria-hidden="true" />Pagamento protegido</span>
            <span className="inline-flex items-center gap-1.5"><Zap className="h-4 w-4 text-[var(--av-blue)]" aria-hidden="true" />Ativação automática</span>
            <span className="inline-flex items-center gap-1.5"><LockKeyhole className="h-4 w-4 text-[var(--av-blue)]" aria-hidden="true" />Sem dados de cartão no Avanço</span>
          </div>
        </div>
      </section>

      <section className="brand-wrap pricing-plans grid gap-5 pb-10 lg:grid-cols-2" aria-label="Compare os planos">
        <PlanCard
          name="Grátis"
          eyebrow="Para começar"
          price="R$ 0"
          description="Conheça a plataforma e crie seus primeiros simulados."
          features={freeFeatures}
          action={<div className="grid gap-3">
            <Link href="/sign-up" className="brand-cta brand-secondary w-full">Criar conta grátis</Link>
            <Link href="/exemplo" className="brand-link inline-flex min-h-11 items-center justify-center text-base">Ver simulado de exemplo</Link>
          </div>}
        />
        <PlanCard
          featured
          name="Pro"
          eyebrow="Para acelerar"
          price={pricing.proMonthly.label === 'A definir' ? 'Preço em configuração' : `R$ ${pricing.proMonthly.label}`}
          description={`Até ${pricing.proLimit} gerações por mês e todos os recursos avançados.`}
          features={proFeatures}
          action={<CheckoutActions monthly={pricing.proMonthly} annual={pricing.proAnnual} />}
        />
      </section>

      <section className="brand-wrap pb-16">
        <div className="brand-card !shadow-none">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--av-soft)] text-[var(--av-blue)]"><ShieldCheck className="h-6 w-6" /></span>
            <div>
              <h2 className="text-xl font-black">Como funciona o pagamento?</h2>
              <div className="brand-muted mt-4 grid gap-4 text-base leading-relaxed sm:grid-cols-3">
                <p><strong className="block text-[var(--av-ink)]">1. Confirme o plano</strong>Você revisa período e valor sem sair desta página.</p>
                <p><strong className="block text-[var(--av-ink)]">2. Pague com segurança</strong>A compra abre na loja Avanço Concursos, processada pela Nuvemshop.</p>
                <p><strong className="block text-[var(--av-ink)]">3. Receba o acesso</strong>O Pro é liberado após a confirmação usando o mesmo e-mail da conta.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>
}

function CheckoutActions({ monthly, annual }: { monthly: { label: string; url: string }; annual: { label: string; url: string } }) {
  if (!monthly.url && !annual.url) return <span className="brand-muted block rounded-lg bg-[var(--av-soft)] px-5 py-3 text-center font-bold">Checkout em configuração</span>

  return <div className="grid gap-3">
    {monthly.url && <CheckoutButton interval="MONTHLY" priceLabel={monthly.label} className="brand-cta w-full">Assinar mensal{monthly.label !== 'A definir' ? ` · R$ ${monthly.label}` : ''}</CheckoutButton>}
    {annual.url && <CheckoutButton interval="ANNUAL" priceLabel={annual.label} className="brand-cta brand-secondary w-full">Assinar anual{annual.label !== 'A definir' ? ` · R$ ${annual.label}` : ''}</CheckoutButton>}
  </div>
}

function PlanCard({ name, eyebrow, price, description, features, action, featured = false }: { name: string; eyebrow: string; price: string; description: string; features: string[]; action: React.ReactNode; featured?: boolean }) {
  return (
    <article className="brand-card flex h-full flex-col !shadow-none">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <p className="brand-kicker">{eyebrow}</p>
        {featured && <span className="brand-label gap-1.5"><Crown className="h-3.5 w-3.5" aria-hidden="true" />Plano completo</span>}
      </div>
      <h2 className="mt-2 text-3xl font-extrabold">{name}</h2>
      <p className="brand-heading mt-4 text-4xl font-extrabold tracking-tight">{price}</p>
      <p className="brand-muted mt-2 text-base leading-relaxed">{description}</p>
      <ul className="my-6 grid gap-2 sm:grid-cols-2">
        {features.map((feature) => <li key={feature} className="flex items-start gap-2.5 text-base"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[var(--av-ok-bg)] text-[var(--av-ok)]"><Check className="h-3.5 w-3.5" aria-hidden="true" /></span>{feature}</li>)}
      </ul>
      <div className="mt-auto">{action}</div>
    </article>
  )
}
