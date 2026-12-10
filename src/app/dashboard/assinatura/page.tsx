import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { BookOpenCheck, BrainCircuit, CheckCircle2, Clock3, FileScan, Headphones, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react'
import DashboardShell from '@/components/dashboard/DashboardShell'
import { CheckoutButton } from '@/components/billing/CheckoutButton'
import { PaymentStatusBanner } from '@/components/billing/PaymentStatusBanner'
import { getAuthenticatedUserFromCookie } from '@/lib/server-auth'
import { prisma } from '@/lib/prisma'
import { getMonthlyUsage } from '@/lib/usage-limit'
import { supportEmail } from '@/lib/public-contact'
import { getPublicPricing, isSubscriptionActive } from '@/lib/plans'

import { getAsaasSandboxConfig } from '@/lib/asaas-sandbox'

export const dynamic = 'force-dynamic'

type SubscriptionPageProps = {
  searchParams?: Promise<{ payment?: string; checkout?: string; sandbox?: string }>
}

export default async function SubscriptionPage({ searchParams }: SubscriptionPageProps) {
  const cookie = (await headers()).get('cookie') || ''
  const user = await getAuthenticatedUserFromCookie(cookie)
  if (!user) redirect('/sign-in')

  const queryPromise: Promise<{ payment?: string; checkout?: string; sandbox?: string }> = searchParams || Promise.resolve({})
  const [subscription, usage, query] = await Promise.all([
    prisma.subscription.findUnique({ where: { userId: user.id } }),
    getMonthlyUsage(user.id, user.email),
    queryPromise,
  ])
  const pricing = getPublicPricing()
  const sandbox = getAsaasSandboxConfig()
  const sandboxPriceLabel = sandbox ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(sandbox.priceCents / 100) : undefined
  const active = isSubscriptionActive(subscription)
  const renewalCanceled = subscription?.status === 'CANCELED' && active
  const usageLabel = usage.unlimited ? `${usage.used} gerações neste mês · uso ilimitado` : `${usage.used} de ${usage.limit} gerações usadas neste mês`
  const usagePercent = usage.limit && usage.limit > 0 ? Math.min(100, (usage.used / usage.limit) * 100) : 0

  return <DashboardShell>
    <div className="brand-study work-page work-subscription mx-auto max-w-6xl p-4 pb-12 sm:p-6 lg:p-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="brand-kicker">CONTA E BENEFÍCIOS</p>
          <h1 className="brand-section-title">Minha assinatura</h1>
          <p className="brand-muted mt-3 text-lg">Acompanhe seu plano e o consumo mensal. Compare os recursos Pro quando quiser avançar.</p>
        </div>
        <span className="brand-muted text-sm font-bold">Plano atual: {active ? 'Pro' : 'Grátis'}</span>
      </header>
      <PaymentStatusBanner initialState={query.payment} active={active} sandboxAsaas={sandbox?.userId === user.id && (query.sandbox === 'asaas' || subscription?.provider === 'ASAAS_SANDBOX')} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <section className="brand-card work-plan-summary brand-dashboard-next">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--av-soft)] text-[var(--av-blue)]"><CheckCircle2 className="h-6 w-6" /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-black">Plano {active ? 'Pro' : 'Grátis'}</h2>
              <p className="mt-1 text-sm text-[var(--av-muted)]">{usageLabel}</p>
              {!usage.unlimited && (usage.limit ?? 0) > 0 && <div className="brand-track mt-4" role="progressbar" aria-label="Uso mensal de gerações" aria-valuenow={Math.round(usagePercent)} aria-valuemax={100} aria-valuetext={usageLabel}>
                <span style={{ width: `${usagePercent}%` }} />
              </div>}
            </div>
          </div>
          {renewalCanceled && <p className="mt-5 rounded-xl bg-[var(--av-warn-bg)] px-4 py-3 text-sm font-semibold text-[var(--av-warn)]">Seu acesso Pro permanece ativo até o fim do período já pago.</p>}
          {active && subscription?.currentPeriodEnd && <p className="mt-5 flex items-center gap-2 text-sm text-[var(--av-muted)]"><Clock3 className="h-4 w-4" />Acesso vigente até <strong>{subscription.currentPeriodEnd.toLocaleDateString('pt-BR')}</strong>.</p>}
        </section>

        <section className="brand-card !shadow-none">
          <div className="flex items-center gap-3"><ShieldCheck className="h-6 w-6 text-[var(--av-blue)]" /><h2 className="text-lg font-black">Pagamento protegido</h2></div>
          <p className="mt-3 text-sm leading-relaxed text-[var(--av-muted)]">{subscription?.provider === 'ASAAS_SANDBOX' ? 'Assinatura simulada no Asaas Sandbox. Nenhuma cobrança real.' : 'Os dados de pagamento são tratados pela Nuvemshop/Nuvem Pago. O Avanço recebe apenas a confirmação necessária para liberar seu acesso.'}</p>
        </section>
      </div>

      {sandbox?.userId === user.id && !active && (!subscription || subscription.provider === 'ASAAS_SANDBOX') &&
        <section className="brand-card mt-6" aria-label="Checkout Asaas Sandbox">
          <p className="brand-kicker">Ambiente de teste</p>
          <h2 className="mt-2 text-xl font-black">Assinatura mensal Asaas Sandbox</h2>
          <p className="brand-muted mt-2">Valor fictício: R$ {sandboxPriceLabel}/mês. Não insira dados de cartão reais.</p>
          <CheckoutButton sandboxAsaas interval="MONTHLY" priceLabel={sandboxPriceLabel} className="brand-cta mt-4">Testar checkout Asaas</CheckoutButton>
        </section>}
      {!active && <section className="brand-card mt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="brand-kicker">Upgrade Pro</p><h2 className="mt-2 text-2xl font-black">Escolha o período de acesso</h2><p className="mt-2 text-sm text-[var(--av-muted)]">Você revisará tudo em uma janela antes de seguir para o pagamento seguro.</p></div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[var(--av-ok-bg)] px-3 py-1.5 text-xs font-black text-[var(--av-ok)]"><ShieldCheck className="h-4 w-4" /> Ativação automática</span>
        </div>
        {pricing.proMonthly.url || pricing.proAnnual.url ? <div className="mt-7 grid gap-4 md:grid-cols-2">
          {pricing.proMonthly.url && <article className="brand-card !p-5 !shadow-none"><p className="text-xs font-black uppercase tracking-wider text-[var(--av-muted)]">Mensal</p><p className="mt-2 text-2xl font-black">R$ {pricing.proMonthly.label}</p><p className="mt-1 text-sm text-[var(--av-muted)]">1 mês de acesso Pro</p><CheckoutButton interval="MONTHLY" priceLabel={pricing.proMonthly.label} autoOpen={query.checkout === 'MONTHLY'} className="brand-cta brand-secondary mt-5 w-full">Escolher mensal</CheckoutButton></article>}
          {pricing.proAnnual.url && <article className="brand-card !border-[var(--av-blue)] !p-5 !shadow-none"><p className="text-xs font-black uppercase tracking-wider text-[var(--av-blue)]">Anual</p><p className="mt-2 text-2xl font-black">R$ {pricing.proAnnual.label}</p><p className="mt-1 text-sm text-[var(--av-muted)]">12 meses de acesso Pro</p><CheckoutButton interval="ANNUAL" priceLabel={pricing.proAnnual.label} autoOpen={query.checkout === 'ANNUAL'} className="brand-cta mt-5 w-full">Escolher anual</CheckoutButton></article>}
        </div> : <p className="mt-5 rounded-xl bg-[var(--av-warn-bg)] p-4 text-sm text-[var(--av-warn)]">Checkout ainda não configurado.</p>}
      </section>}

      <section className="work-ledger mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {([
          [FileScan, 'OCR inteligente', 'Use também materiais digitalizados.'],
          [BrainCircuit, 'Relatórios avançados', 'Entenda lacunas e evolução.'],
          [BookOpenCheck, 'Plano de estudos', 'Organize tarefas e revisões.'],
          [Sparkles, 'Até 50 questões', 'Monte simulados mais completos.'],
        ] as [LucideIcon, string, string][]).map(([Icon, title, description]) => <article key={title} className="brand-card !p-5 !shadow-none"><Icon className="h-5 w-5 text-[var(--av-blue)]" /><h3 className="mt-3 font-black">{title}</h3><p className="mt-1 text-sm text-[var(--av-muted)]">{description}</p></article>)}
      </section>

      <section className="brand-card mt-6 flex flex-col gap-4 !shadow-none sm:flex-row sm:items-center sm:justify-between">
        <div><div className="flex items-center gap-2"><Headphones className="h-5 w-5 text-[var(--av-blue)]" /><h2 className="text-lg font-black">Precisa de ajuda com seu acesso?</h2></div><p className="mt-2 text-sm text-[var(--av-muted)]">Compras, reembolsos e ajustes são conferidos pelo suporte com os dados do pedido.</p></div>
        {supportEmail && <a href={`mailto:${supportEmail}?subject=Assinatura%20Avan%C3%A7o`} className="brand-cta brand-secondary shrink-0">Falar com o suporte</a>}
      </section>
    </div>
  </DashboardShell>
}
