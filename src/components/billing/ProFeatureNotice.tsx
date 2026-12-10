import Link from 'next/link'
import { Crown } from 'lucide-react'

export function ProFeatureNotice({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto max-w-3xl p-4 pb-10 sm:p-6 lg:p-8">
      <section className="brand-card brand-dashboard-next">
        <p className="brand-label gap-2"><Crown className="h-4 w-4" aria-hidden="true" /> Recurso do plano Pro</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        <p className="brand-muted mt-2 max-w-xl text-lg">{description}</p>
        <div className="brand-inset mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="brand-muted">Faça upgrade para liberar este recurso e gerar simulados com até 50 questões.</p>
          <Link href="/dashboard/assinatura" className="brand-cta">Conhecer o Pro</Link>
        </div>
      </section>
    </div>
  )
}
