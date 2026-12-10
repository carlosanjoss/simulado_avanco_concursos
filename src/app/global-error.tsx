'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import * as Sentry from '@sentry/nextjs'
import './globals.css'
import './brand.css'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { BrandState } from '@/components/shared/BrandState'

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { Sentry.captureException(error) }, [error])

  return (
    <html lang="pt-BR">
      <body>
        <main className="brand-page grid place-items-center px-4 py-12">
          <div className="w-full max-w-2xl">
            <Link href="/" aria-label="Página inicial" className="mb-6 inline-flex"><BrandLogo /></Link>
            <BrandState tone="error" level="h1" title="Não foi possível carregar esta página" detail="Tente novamente ou volte para a página inicial.">
              {error.digest && <p className="brand-muted break-all text-sm">Código de referência: {error.digest}</p>}
              <div className="brand-actions">
                <button type="button" onClick={retry} className="brand-cta">Tentar novamente</button>
                <Link href="/" className="brand-cta brand-secondary">Ir para o início</Link>
              </div>
            </BrandState>
          </div>
        </main>
      </body>
    </html>
  )
}
