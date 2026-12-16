'use client'

import Link from 'next/link'
import Image from 'next/image'
import { Check, ChevronDown, ShieldCheck } from 'lucide-react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { QuizExample } from '@/components/shared/QuizExample'
import { useAuth } from '@/components/providers'
import { ThemeToggle } from '@/components/ThemeToggle'

const steps = [
  ['Envie o PDF', 'Envie o PDF que já faz parte do seu estudo.'],
  ['Escolha o assunto', 'Escolha os tópicos e pratique questão por questão.'],
  ['Revise as respostas', 'Confira a explicação e, quando houver, o trecho citado.'],
]

const plans = [
  { title: 'Grátis', flag: 'Para começar', features: ['2 gerações por mês', 'Até 20 questões por simulado', 'Histórico básico', 'Até 3 materiais ativos'] },
  { title: 'Pro', flag: 'Para revisar mais', features: ['30 gerações por mês e até 50 questões', 'OCR para PDFs digitalizados', 'Até 5 materiais no mesmo simulado', 'Editor de questões, relatórios e caderno de erros'] },
]

const questions = [
  ['Como funciona o acesso?', 'Crie sua conta gratuitamente pelo site e confirme seu e-mail para começar.'],
  ['Quais PDFs são aceitos?', 'Use PDFs de até 20 MB e 400 páginas. PDFs com texto extraível funcionam nos dois planos. Para PDFs digitalizados, o Pro inclui OCR.'],
  ['Posso escolher os assuntos?', 'Sim. O campo de tópicos de foco ajuda a priorizar os assuntos presentes no PDF.'],
  ['Meu PDF fica armazenado?', 'O arquivo original não fica na biblioteca. Texto extraído e vetores dos materiais processados são mantidos para reutilização até você excluir o material. Arquivar apenas o tira da lista ativa.'],
]

export default function LandingPage() {
  const { user } = useAuth()
  const startPath = user ? '/dashboard/novo' : '/sign-up'
  return (
    <div className="brand-page cover-page exam-home">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-slate-900">Ir para o conteúdo</a>
      <header className="exam-home-header">
        <div className="exam-home-wrap exam-home-bar">
          <Link href="/" aria-label="Página inicial"><BrandLogo /></Link>
          <nav aria-label="Navegação principal">
            <a href="#recursos" aria-label="Testar uma questão">Questão de exemplo</a>
            <Link href={user ? '/dashboard' : '/sign-in'} className="exam-home-enter">{user ? 'Meu painel' : 'Entrar'}</Link>
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <div className="exam-home-wrap">
          <div className="exam-home-intro">
            <section aria-labelledby="hero-title">
              <p className="exam-home-kicker">Preparação para concursos</p>
              <h1 id="hero-title">Treine com a sua apostila</h1>
              <p className="exam-home-lead">Envie o PDF que você está estudando. Responda às questões e confira a explicação de cada resposta.</p>
              <Link href={startPath} className="exam-home-start">Criar simulado <span aria-hidden="true">→</span></Link>
            </section>
            <section id="recursos" tabIndex={-1} aria-label="Questão de exemplo" className="exam-home-try"><QuizExample variant="paper" /></section>
          </div>
          <section className="exam-home-use" id="como-funciona" aria-labelledby="flow-title">
            <div>
              <h2 id="flow-title">Da apostila à revisão</h2>
              <p>Escolha o assunto, faça o simulado e volte nas questões que errou.</p>
            </div>
            <Image className="exam-home-art" src="/images/hero-study.png" alt="Livros, agenda e notebook com o Avanço Simulados" width={1448} height={1086} sizes="(max-width: 650px) 76px, 115px" priority />
          </section>
          <details className="exam-home-guide">
            <summary>Como funciona</summary>
            <ol>{steps.map(([title, description]) => <li key={title}><strong>{title}:</strong> {description}</li>)}</ol>
            <Link href="/exemplo" className="brand-link inline-flex min-h-11 items-center">Abrir demonstração em tela cheia</Link>
          </details>
        </div>
        <section id="planos" className="brand-section brand-band" aria-labelledby="plans-title">
          <div className="brand-wrap">
            <p className="brand-kicker">PLANOS</p>
            <h2 id="plans-title" className="brand-section-title">O que cada plano inclui</h2>
            <div className="storefront-plan-list">
              {plans.map(({ title, flag, features }) => (
                <article className="storefront-plan-row" key={title}>
                  <p className="brand-muted">{flag}</p>
                  <h3 className="mt-2 text-3xl font-extrabold">{title}</h3>
                  <ul className="storefront-plan-features">{features.map((feature) => <li key={feature} className="flex gap-2"><Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{feature}</li>)}</ul>
                  <div><Link href={title === 'Pro' ? '/precos' : startPath} className="brand-cta brand-secondary">{title === 'Pro' ? 'Comparar planos' : user ? 'Criar simulado' : 'Criar conta grátis'}</Link></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="brand-wrap brand-section brand-grid" aria-labelledby="faq-title">
          <div id="seguranca">
            <p className="brand-kicker">SEUS MATERIAIS</p>
            <h2 id="faq-title" className="brand-section-title">Dúvidas sobre os simulados</h2>
            <Link href="/privacidade" className="brand-link mt-4 inline-flex min-h-11 items-center gap-2"><ShieldCheck className="h-5 w-5" aria-hidden="true" /> Política de Privacidade</Link>
          </div>
          <div id="faq" className="space-y-3">
            {questions.map(([question, answer]) => <details key={question} className="storefront-question group py-3"><summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 font-bold">{question}<ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" /></summary><p className="brand-muted pt-2 text-base">{answer}</p></details>)}
          </div>
        </section>
      </main>
      <footer className="brand-footer">
        <div className="brand-wrap">
          <Link href="/" aria-label="Página inicial"><BrandLogo compact /></Link>
          <p>Um produto da Avanço Concursos</p>
          <nav className="flex flex-wrap gap-4" aria-label="Rodapé"><Link href="/precos">Planos</Link><Link href="/termos">Termos</Link><Link href="/privacidade">Privacidade</Link></nav>
        </div>
      </footer>
    </div>
  )
}
