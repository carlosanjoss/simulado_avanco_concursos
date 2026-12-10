import Link from 'next/link'
import { BookOpenCheck, Files, History, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

const copy = {
  enter: ['Seu lugar de estudo', 'Retome de onde parou.', 'Seus materiais, simulados e revisões ficam juntos.'],
  signup: ['Comece pelo seu material', 'Seu caderno começa aqui.', 'Crie uma conta e transforme um PDF de estudo em prática.'],
  recovery: ['Segurança da conta', 'Volte ao seu caderno.', 'Recupere o acesso para continuar seus estudos.'],
  verify: ['Segurança da conta', 'Confirme seu endereço.', 'A confirmação do e-mail protege o acesso ao seu caderno.'],
} as const

export function PublicAccessFrame({ variant, children }: { variant: keyof typeof copy; children: ReactNode }) {
  const [label, headline, description] = copy[variant]
  const study = variant === 'enter' || variant === 'signup'
  return (
    <main className="brand-page access-frame">
      <div className="access-story">
        <Link href="/" aria-label="Página inicial" className="access-logo"><BrandLogo /></Link>
        <div className="access-editorial">
          <p>{label}</p>
          <div className="access-headline">{headline}</div>
          <span>{description}</span>
          <ul>
            {study ? <>
              <li><Files aria-hidden="true" /> Reaproveite seus PDFs</li>
              <li><BookOpenCheck aria-hidden="true" /> Treine com questões</li>
              <li><History aria-hidden="true" /> Acompanhe suas revisões</li>
            </> : <li><ShieldCheck aria-hidden="true" /> Área de acesso à conta</li>}
          </ul>
        </div>
      </div>
      <div className="access-form-area">
        <div className="access-tools"><Link href="/" className="brand-link">Início</Link><ThemeToggle /></div>
        {children}
      </div>
    </main>
  )
}
