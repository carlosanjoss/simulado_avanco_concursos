import { BrandState } from '@/components/shared/BrandState'

export default function DashboardLoading() {
  return (
    <main className="brand-study min-h-dvh px-4 py-12">
      <BrandState tone="loading" title="Carregando página" detail="Os dados da sua área de estudo já vão aparecer." />
    </main>
  )
}
