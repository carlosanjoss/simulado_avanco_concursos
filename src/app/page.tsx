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
    <div className="brand-page cover-page">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-slate-900">Ir para o conteúdo</a>
      <header className="brand-top storefront-header">
        <p className="storefront-strip">Avanço Concursos · Área de simulados</p>
        <div className="brand-wrap brand-header">
          <Link href="/" aria-label="Página inicial"><BrandLogo light /></Link>
          <nav aria-label="Navegação principal">
            <a href="#como-funciona">Como funciona</a>
            <a href="#recursos">Demonstração</a>
            <a href="#planos">Planos</a>
          </nav>
          <div className="brand-header-actions">
            <ThemeToggle />
            <Link href={user ? '/dashboard' : '/sign-in'} className="brand-cta brand-secondary">{user ? 'Meu painel' : 'Entrar'}</Link>
          </div>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <div className="storefront-hero-band"><section className="brand-wrap brand-hero cover-hero" id="inicio" aria-labelledby="hero-title">
          <div>
            <p className="brand-kicker">PREPARAÇÃO PARA CONCURSOS</p>
            <h1 id="hero-title">Simulados de concurso <em>com a sua apostila</em></h1>
            <p className="brand-lead">Envie o PDF que você já usa para estudar. Faça questões sobre o conteúdo e confira a explicação de cada resposta.</p>
            <div className="brand-actions">
              <Link href={startPath} className="brand-cta">{user ? 'Criar novo simulado' : 'Gerar meu primeiro simulado'}</Link>
              <a href="#recursos" className="brand-cta brand-secondary">Testar uma questão</a>
            </div>
            <p className="brand-microcopy"><Check aria-hidden="true" className="mr-1 inline h-4 w-4 align-text-bottom" /> Teste a questão sem criar conta. Sua resposta não é salva.</p>
          </div>
          <Image className="storefront-art" src="/images/hero-study.png" alt="Livros, agenda e notebook com o Avanço Simulados" width={1448} height={1086} sizes="(max-width: 760px) 92vw, 48vw" priority />
        </section></div>

        <section className="brand-band storefront-workflow" id="como-funciona" aria-labelledby="flow-title">
          <div className="brand-wrap brand-flow">
            <div><p className="brand-kicker">COMO FUNCIONA</p><h2 id="flow-title">Da apostila ao simulado</h2></div>
            <ol>{steps.map(([title, description]) => <li key={title}><b>{title}</b><p>{description}</p></li>)}</ol>
          </div>
        </section>

        <section id="recursos" tabIndex={-1} className="brand-wrap brand-section storefront-demo scroll-mt-24" aria-labelledby="demo-title"><div className="storefront-demo-copy">
            <p className="brand-kicker mb-2">Demonstração sem cadastro</p>
            <h2 id="demo-title" className="mb-3 text-xl font-extrabold tracking-tight">Questão de matemática: porcentagem</h2>
            <p className="brand-muted">Veja como funciona: responda e leia a explicação. Não é preciso criar conta.</p>
            <Link href="/exemplo" className="brand-link mt-2 inline-flex min-h-11 items-center">Abrir demonstração em tela cheia</Link></div><QuizExample />
        </section>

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
