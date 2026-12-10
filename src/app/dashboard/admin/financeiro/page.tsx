import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import DashboardShell from '@/components/dashboard/DashboardShell'
import { getAuthenticatedUserFromCookie } from '@/lib/server-auth'
import { prisma } from '@/lib/prisma'
import { isSubscriptionActive } from '@/lib/plans'
import SubscriptionActions from './SubscriptionActions'

export const dynamic = 'force-dynamic'

export default async function AdminBillingPage() {
  const user = await getAuthenticatedUserFromCookie((await headers()).get('cookie'))
  if (!user) redirect('/sign-in')
  if (!user.isAdmin) redirect('/dashboard')

  const [subscriptions, failed, unmatched, events] = await Promise.all([
    prisma.subscription.findMany({
      where: { provider: 'NUVEMSHOP' },
      take: 100,
      orderBy: { updatedAt: 'desc' },
      include: { user: { select: { email: true, name: true } } },
    }),
    prisma.paymentEvent.count({ where: { status: 'FAILED', provider: 'NUVEMSHOP' } }),
    prisma.paymentEvent.count({ where: { status: 'IGNORED', provider: 'NUVEMSHOP' } }),
    prisma.paymentEvent.findMany({
      where: { provider: 'NUVEMSHOP' },
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { email: true, name: true } } },
    }),
  ])
  const entitled = subscriptions.filter((subscription) => isSubscriptionActive(subscription)).length

  return (
    <DashboardShell>
      <div className="brand-study work-page work-finance mx-auto max-w-7xl p-4 pb-10 sm:p-6 lg:p-7">
        <header className="work-section-banner"><p className="brand-kicker">Administração</p>
        <h1 className="brand-section-title !text-[clamp(1.9rem,4vw,2.8rem)]">Assinaturas e pagamentos</h1>
        <p className="brand-muted mt-2">Consulte o histórico de assinaturas e eventos de pagamentos anteriores.</p></header>
        <div className="work-ledger mt-7 grid gap-4 sm:grid-cols-3">
          <Metric label="Contas com acesso Pro" value={entitled} tone="emerald" />
          <Metric label="Eventos com falha" value={failed} tone="red" />
          <Metric label="Eventos não vinculados" value={unmatched} tone="amber" />
        </div>

        <section className="brand-card mt-6 overflow-hidden !p-0">
          <div className="border-b border-[var(--av-line)] px-6 py-5">
            <h2 className="text-xl font-extrabold tracking-tight">Assinaturas</h2>
            <p className="text-sm brand-muted">Antes de marcar uma assinatura como cancelada aqui, cancele a recorrência no painel do prestador que processou a assinatura. O acesso pago continua até o fim do período vigente.</p>
          </div>
          <div role="region" aria-label="Assinaturas cadastradas" tabIndex={0} className="dashboard-scrollbar max-h-[min(52vh,560px)] overflow-auto">
            <table className="brand-table w-full min-w-[900px] text-left text-sm"><caption className="sr-only">Assinaturas cadastradas</caption>
              <thead className="sticky top-0 z-10 bg-[var(--av-soft)] brand-muted"><tr><th className="px-5 py-3">Cliente</th><th className="px-5 py-3">Plano</th><th className="px-5 py-3">Situação</th><th className="px-5 py-3">Período</th><th className="px-5 py-3">Último pagamento</th><th className="px-5 py-3">Ação</th></tr></thead>
              <tbody>{subscriptions.map((subscription) => {
                const hasAccess = isSubscriptionActive(subscription)
                return <tr key={subscription.id} className="border-t border-[var(--av-line)]"><td className="px-5 py-4"><p className="font-bold">{subscription.user.name || 'Sem nome'}</p><p className="break-all text-xs brand-muted">{subscription.user.email}</p></td><td className="px-5 py-4">{subscription.planCode} {subscription.billingInterval ? `· ${subscription.billingInterval === 'ANNUAL' ? 'anual' : 'mensal'}` : ''}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${hasAccess ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-[var(--av-ink)]'}`}>{subscription.status === 'CANCELED' && hasAccess ? 'Cancelada · acesso vigente' : subscription.status}</span></td><td className="whitespace-nowrap px-5 py-4">{subscription.currentPeriodEnd ? `até ${subscription.currentPeriodEnd.toLocaleDateString('pt-BR')}` : '—'}</td><td className="whitespace-nowrap px-5 py-4">{subscription.lastPaidAt ? subscription.lastPaidAt.toLocaleDateString('pt-BR') : '—'}</td><td className="px-5 py-4"><SubscriptionActions id={subscription.id} status={subscription.status} /></td></tr>
              })}</tbody>
            </table>
            {subscriptions.length === 0 && <p className="p-8 text-center brand-muted">Nenhuma assinatura registrada.</p>}
          </div>
        </section>

        <section className="brand-card mt-6 overflow-hidden !p-0">
          <div className="border-b border-[var(--av-line)] px-6 py-5">
            <h2 className="text-xl font-extrabold tracking-tight">Eventos de pagamentos anteriores</h2>
            <p className="text-sm brand-muted">Use esta lista para identificar pagamentos sem conta correspondente e falhas de sincronização.</p>
          </div>
          <div role="region" aria-label="Eventos recentes de pagamento" tabIndex={0} className="dashboard-scrollbar max-h-[min(52vh,560px)] overflow-auto">
            <table className="brand-table w-full min-w-[760px] text-left text-sm"><caption className="sr-only">Eventos de pagamento</caption><thead className="sticky top-0 z-10 bg-[var(--av-soft)] brand-muted"><tr><th className="px-5 py-3">Data</th><th className="px-5 py-3">Evento</th><th className="px-5 py-3">Pedido</th><th className="px-5 py-3">Conta</th><th className="px-5 py-3">Status</th></tr></thead><tbody>{events.map((event) => <tr key={event.id} className="border-t border-[var(--av-line)]"><td className="whitespace-nowrap px-5 py-4">{event.createdAt.toLocaleString('pt-BR')}</td><td className="px-5 py-4 font-mono text-xs">{event.eventType}</td><td className="px-5 py-4">{event.providerOrderId || '—'}</td><td className="px-5 py-4">{event.user?.email || 'Não vinculada'}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${event.status === 'PROCESSED' ? 'bg-emerald-50 text-emerald-700' : event.status === 'FAILED' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{event.status}</span></td></tr>)}</tbody></table>
            {events.length === 0 && <p className="p-8 text-center brand-muted">Nenhum evento recebido.</p>}
          </div>
        </section>
      </div>
    </DashboardShell>
  )
}

function Metric({ label, value, tone }: { label: string; value: number; tone: 'emerald' | 'red' | 'amber' }) {
  const colors = { emerald: 'border-t-emerald-600', red: 'border-t-red-500', amber: 'border-t-[var(--av-emphasis)]' }
  return <article className={`brand-card !border-t-4 ${colors[tone]}`}><p className="text-3xl font-black">{value}</p><p className="mt-1 text-sm font-bold">{label}</p></article>
}
