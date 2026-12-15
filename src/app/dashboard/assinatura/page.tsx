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
import { isSubscriptionActive } from '@/lib/plans'
import { getUserPlanAccess } from '@/lib/plan-access'

import { getAsaasSandboxConfig } from '@/lib/asaas-sandbox'

export const dynamic = 'force-dynamic'

type SubscriptionPageProps = {
  searchParams?: Promise<{ payment?: string; sandbox?: string }>
}

export default async function SubscriptionPage({ searchParams }: SubscriptionPageProps) {
  const cookie = (await headers()).get('cookie') || ''
  const user = await getAuthenticatedUserFromCookie(cookie)
  if (!user) redirect('/sign-in')

  const queryPromise: Promise<{ payment?: string; sandbox?: string }> = searchParams || Promise.resolve({})
  const [subscription, usage, query, access] = await Promise.all([
    prisma.subscription.findUnique({ where: { userId: user.id } }),
    getMonthlyUsage(user.id, user.email),
    queryPromise,
    getUserPlanAccess(user),
  ])
  const sandbox = getAsaasSandboxConfig()
  const sandboxPriceLabel = sandbox ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(sandbox.priceCents / 100) : undefined
  const active = isSubscriptionActive(subscription)
  const canTestCheckout = sandbox?.userId === user.id && !active
    && (!subscription || subscription.provider === 'ASAAS_SANDBOX')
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
        <span className="brand-muted text-sm font-bold">Assinatura atual: {active ? 'Pro' : 'Grátis'}</span>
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
          {!active && access.planCode === 'PRO' && <p className="mt-5 text-sm text-[var(--av-muted)]">Benefícios Pro concedidos à sua conta, sem assinatura paga. O limite de gerações acima continua válido.</p>}
          {renewalCanceled && <p className="mt-5 rounded-xl bg-[var(--av-warn-bg)] px-4 py-3 text-sm font-semibold text-[var(--av-warn)]">Seu acesso Pro permanece ativo até o fim do período já pago.</p>}
          {active && subscription?.currentPeriodEnd && <p className="mt-5 flex items-center gap-2 text-sm text-[var(--av-muted)]"><Clock3 className="h-4 w-4" />Acesso vigente até <strong>{subscription.currentPeriodEnd.toLocaleDateString('pt-BR')}</strong>.</p>}
        </section>

        <section className="brand-card !shadow-none">
          <div className="flex items-center gap-3"><ShieldCheck className="h-6 w-6 text-[var(--av-blue)]" /><h2 className="text-lg font-black">Pagamento protegido</h2></div>
          <p className="mt-3 text-sm leading-relaxed text-[var(--av-muted)]">{subscription?.provider === 'ASAAS_SANDBOX' ? 'Assinatura simulada no Asaas Sandbox. Nenhuma cobrança real.' : 'Quando as vendas abrirem, o Asaas processará o pagamento. O Avanço não recebe os dados completos do cartão.'}</p>
        </section>
      </div>

      {canTestCheckout &&
        <section className="brand-card mt-6" aria-label="Checkout Asaas Sandbox">
          <p className="brand-kicker">Ambiente de teste</p>
          <h2 className="mt-2 text-xl font-black">Assinatura mensal Asaas Sandbox</h2>
          <p className="brand-muted mt-2">Valor fictício: R$ {sandboxPriceLabel}/mês. Não insira dados de cartão reais.</p>
          <CheckoutButton priceLabel={sandboxPriceLabel} className="brand-cta mt-4">Testar checkout Asaas</CheckoutButton>
        </section>}
      {!active && !canTestCheckout && <section className="brand-card mt-6">
        <p className="brand-kicker">Plano Pro</p>
        <h2 className="mt-2 text-2xl font-black">Novas assinaturas em breve</h2>
        <p className="brand-muted mt-2">A contratação pelo Asaas ainda não está disponível. Você pode continuar usando o plano Grátis.</p>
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
