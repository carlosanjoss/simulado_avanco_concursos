'use client'

import Link from 'next/link'
import { BookOpenCheck, Check, ChevronDown, ShieldCheck } from 'lucide-react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { QuizExample } from '@/components/shared/QuizExample'
import { useAuth } from '@/components/providers'
import { ThemeToggle } from '@/components/ThemeToggle'

const steps = [
  ['Seu material', 'Envie o PDF que já faz parte do seu estudo.'],
  ['Seu simulado', 'Escolha os tópicos e pratique questão por questão.'],
  ['Sua revisão', 'Confira a explicação e, quando houver, o trecho citado.'],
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
      <header className="brand-top">
        <div className="brand-wrap brand-header">
          <Link href="/" aria-label="Página inicial"><BrandLogo /></Link>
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
      <main id="conteudo">
        <section className="brand-wrap brand-hero cover-hero" id="inicio" aria-labelledby="hero-title">
          <div>
            <p className="brand-kicker">ESTUDO PARA CONCURSOS</p>
            <h1 id="hero-title">Seu PDF vira <em>treino.</em></h1>
            <p className="brand-lead">Crie simulados com seu material, consulte os trechos que ajudam a entender a correção e saiba o que revisar.</p>
            <div className="brand-actions">
              <Link href={startPath} className="brand-cta">{user ? 'Criar novo simulado' : 'Gerar meu primeiro simulado'}</Link>
              <a href="#recursos" className="brand-cta brand-secondary">Testar uma questão</a>
            </div>
            <p className="brand-microcopy"><Check aria-hidden="true" className="mr-1 inline h-4 w-4 align-text-bottom" /> Demonstração sem cadastro. A resposta de exemplo não é salva.</p>
          </div>
          <div className="brand-preview" aria-label="Exemplo de correção com trecho de apoio">
            <div className="brand-sheet-wrap"><div className="brand-sheet">
              <div className="brand-sheet-top"><b><BookOpenCheck className="mr-2 inline h-5 w-5 align-text-bottom" aria-hidden="true" /> Modo simulado</b><span>DEMONSTRAÇÃO</span></div>
              <div className="brand-sheet-body">
                <div className="brand-sheet-meta"><span>MATEMÁTICA</span><span>QUESTÃO 03 / 10</span></div>
                <div className="brand-track" aria-hidden="true"><span className="w-[30%]" /></div>
                <h2>Desconto de 20%. Depois, aumento de 10% sobre o valor com desconto.</h2>
                <p>Uma apostila custava R$ 500. Qual é o preço final?</p>
                <div className="brand-sheet-answer"><b>C</b><strong>R$ 440</strong><small>✓ Resposta correta</small></div>
                <figure className="brand-citation"><figcaption><b>Apostila fictícia de matemática · página 12</b></figcaption><blockquote>O segundo percentual é calculado sobre o valor que resultou do primeiro.</blockquote></figure>
              </div>
            </div></div>
            <span className="brand-bookmark">DO MATERIAL À REVISÃO</span>
          </div>
        </section>

        <section className="brand-band" id="como-funciona" aria-labelledby="flow-title">
          <div className="brand-wrap brand-flow">
            <div><p className="brand-kicker">COMO FUNCIONA</p><h2 id="flow-title">Do material ao próximo passo.</h2></div>
            <ol>{steps.map(([title, description]) => <li key={title}><b>{title}</b><p>{description}</p></li>)}</ol>
          </div>
        </section>

        <section className="brand-wrap brand-section brand-grid" id="recursos" aria-labelledby="demo-title">
          <div>
            <p className="brand-kicker">EXPERIMENTE</p>
            <h2 id="demo-title" className="brand-section-title">Uma questão.<br />Uma correção que explica.</h2>
            <p className="brand-lead">A fonte faz parte da correção. Responda e veja como consultar um trecho do material para revisar o raciocínio.</p>
          </div>
          <QuizExample />
        </section>

        <section id="planos" className="brand-section brand-band" aria-labelledby="plans-title">
          <div className="brand-wrap">
            <p className="brand-kicker">PLANOS</p>
            <h2 id="plans-title" className="brand-section-title">Estude no seu ritmo.</h2>
            <div className="mt-7 grid gap-4 sm:grid-cols-2">
              {plans.map(({ title, flag, features }) => (
                <article className="brand-card flex h-full flex-col" key={title}>
                  <p className="brand-kicker">{flag.toLocaleUpperCase('pt-BR')}</p>
                  <h3 className="mt-2 text-3xl font-extrabold">{title}</h3>
                  <ul className="my-4 grow space-y-2 text-base">{features.map((feature) => <li key={feature} className="flex gap-2"><Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{feature}</li>)}</ul>
                  <div><Link href={title === 'Pro' ? '/precos' : startPath} className="brand-cta brand-secondary">{title === 'Pro' ? 'Preços' : user ? 'Criar simulado' : 'Criar conta grátis'}</Link></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="brand-wrap brand-section brand-grid" aria-labelledby="faq-title">
          <div id="seguranca">
            <p className="brand-kicker">SEUS MATERIAIS</p>
            <h2 id="faq-title" className="brand-section-title">Dúvidas frequentes.</h2>
            <Link href="/privacidade" className="brand-link mt-4 inline-flex min-h-11 items-center gap-2"><ShieldCheck className="h-5 w-5" aria-hidden="true" /> Política de Privacidade</Link>
          </div>
          <div id="faq" className="space-y-3">
            {questions.map(([question, answer]) => <details key={question} className="brand-card group !p-4 !shadow-none"><summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 font-bold">{question}<ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" /></summary><p className="brand-muted pt-2 text-base">{answer}</p></details>)}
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
