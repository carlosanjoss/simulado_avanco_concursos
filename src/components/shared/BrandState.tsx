import type { ReactNode } from 'react'

export function BrandState({
  title,
  detail,
  tone = 'empty',
  level: Heading = 'h2',
  children,
}: {
  title: string
  detail: string
  tone?: 'empty' | 'error' | 'loading'
  level?: 'h1' | 'h2'
  children?: ReactNode
}) {
  return (
    <section className="brand-state" data-tone={tone}>
      <div role={tone === 'error' ? 'alert' : tone === 'loading' ? 'status' : undefined}>
        <Heading>{title}</Heading>
        <p className="brand-muted">{detail}</p>
      </div>
      {tone === 'loading' && <progress className="brand-state-progress" aria-label={title} />}
      {children}
    </section>
  )
}
