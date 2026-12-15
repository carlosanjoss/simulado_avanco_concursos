'use client'

import Link from 'next/link'
import { toast } from 'sonner'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BarChart3, BookOpen, CalendarCheck2, CalendarDays, CreditCard, FilePlus2, FileSearch,
  Files, Home, LibraryBig, LogOut, Menu, NotebookTabs, ReceiptText, Scale, UserRound, Users, X,
} from 'lucide-react'
import { BrandState } from '@/components/shared/BrandState'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

const sections = [
  { label: 'Visão geral', items: [
    { href: '/dashboard', label: 'Início', icon: Home },
    { href: '/dashboard/hoje', label: 'Meu plano diário', icon: CalendarCheck2 },
    { href: '/dashboard/relatorios', label: 'Desempenho', icon: BarChart3 },
  ] },
  { label: 'Estudar', items: [
    { href: '/dashboard/materiais', label: 'Meus materiais', icon: Files },
    { href: '/dashboard/materias', label: 'Matérias', icon: BookOpen },
    { href: '/dashboard/questoes', label: 'Banco de questões', icon: LibraryBig },
    { href: '/dashboard/planos', label: 'Plano de estudos', icon: CalendarDays },
    { href: '/dashboard/caderno-erros', label: 'Caderno de erros', icon: NotebookTabs },
    { href: '/dashboard/editais', label: 'Meus editais', icon: FileSearch },
  ] },
  { label: 'Conta', items: [
    { href: '/dashboard/assinatura', label: 'Minha assinatura', icon: CreditCard },
    { href: '/dashboard/perfil', label: 'Perfil', icon: UserRound },
  ] },
]
const administration = { label: 'Administração', items: [
  { href: '/dashboard/admin/usuarios', label: 'Gerenciar usuários', icon: Users },
  { href: '/dashboard/admin/financeiro', label: 'Pagamentos', icon: ReceiptText },
  { href: '/dashboard/admin/curadoria', label: 'Curadoria', icon: Scale },
] }

export default function DashboardShell({ children, focusMode = false }: { children: ReactNode; focusMode?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, isLoading, sessionUnavailable, refresh } = useAuth()
  const dialog = useRef<HTMLDialogElement>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    main.current?.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    const onResize = () => {
      if (window.matchMedia('(min-width: 1100px)').matches) dialog.current?.close()
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  async function signOut() {
    dialog.current?.close()
    const response = await fetch('/api/auth/signout', { method: 'POST' }).catch(() => null)
    if (!response?.ok) {
      toast.error('Não foi possível encerrar a sessão. Tente novamente.')
      return
    }
    await refresh()
    router.push('/')
    router.refresh()
  }

  if (isLoading) return <div className="brand-study min-h-dvh px-4 py-12"><BrandState tone="loading" title="Carregando painel" detail="Estamos preparando sua área de estudo." /></div>
  if (!user && sessionUnavailable) return <main className="brand-study min-h-dvh px-4 py-12"><BrandState tone="error" title="A sessão não pôde ser verificada" detail="Verifique a conexão e tente novamente. Você não precisa sair da conta."><button type="button" onClick={() => void refresh()} className="brand-cta mt-3">Tentar novamente</button></BrandState></main>
  if (!user) return <main className="brand-study min-h-dvh px-4 py-12"><BrandState level="h1" title="Entre para continuar" detail="Sua sessão não está ativa."><Link className="brand-cta mt-3" href={'/sign-in?redirect=' + encodeURIComponent(pathname)}>Entrar</Link></BrandState></main>

  const visible = user.isAdmin ? [...sections, administration] : sections
  const currentSection = visible.find(group => group.items.some(item => item.href === pathname))
  const currentPage = currentSection?.items.find(item => item.href === pathname)?.label
    ?? (pathname === '/dashboard/novo' ? 'Criar simulado' : pathname.endsWith('/editar') ? 'Editor de questões' : 'Simulado')
  const sectionLabel = currentSection?.label || 'Simulados'
  const area = currentSection === administration ? 'admin' : sectionLabel === 'Conta' ? 'account' : sectionLabel === 'Estudar' ? 'library' : 'study'
  const initial = (user.name?.trim() || user.email).slice(0, 1).toLocaleUpperCase('pt-BR')
  const logo = <Link href="/dashboard" aria-label="Ir para o dashboard" className="work-logo"><BrandLogo compact /></Link>

  const links = visible.map(({ label, items }) => (
    <div className="work-nav-group" key={label}>
      <p>{label}</p>
      {items.map(({ href, label: linkLabel, icon: Icon }) => (
        <Link href={href} key={href} aria-current={pathname === href ? 'page' : undefined} onClick={() => dialog.current?.close()}>
          <Icon aria-hidden="true" /> <span>{linkLabel}</span>
        </Link>
      ))}
    </div>
  ))

  if (focusMode) return (
    <div className="brand-study work-focus min-h-screen">
      <header className="work-focus-top">
        {logo}
        <span className="work-focus-label"><BookOpen aria-hidden="true" /> Caderno de prova</span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/dashboard" className="brand-cta brand-secondary">Meu painel</Link>
          <button type="button" onClick={signOut} aria-label="Sair da conta" className="work-exit"><LogOut aria-hidden="true" /></button>
        </div>
      </header>
      {children}
    </div>
  )

  return (
    <div className="brand-study work-shell" data-area={area}>
      <a className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-[var(--av-surface)] focus:p-3" href="#dashboard-content">Ir para o conteúdo</a>
      <aside className="work-rail" aria-label="Barra lateral">
        <div className="work-rail-head">
          {logo}
          <Link href="/dashboard/novo" className="work-create" onClick={() => dialog.current?.close()}><FilePlus2 aria-hidden="true" /> Criar simulado</Link>
        </div>
        <nav aria-label="Navegação principal" className="work-nav">{links}</nav>
        <div className="work-rail-foot">
          <Link href="/dashboard/perfil" className="work-user">
            <span aria-hidden="true">{initial}</span><span><strong>{user.name?.trim() || 'Estudante'}</strong><small>Minha conta</small></span>
          </Link>
          <button type="button" onClick={signOut} aria-label="Sair da conta" className="work-exit"><LogOut aria-hidden="true" /></button>
        </div>
      </aside>
      <div className="work-content">
        <header className="work-toolbar">
          <div className="work-toolbar-start">
            <button type="button" className="brand-icon-control work-mobile-toggle" aria-expanded={mobileOpen} aria-controls="work-mobile-nav" aria-label="Abrir menu" onClick={() => { dialog.current?.showModal(); setMobileOpen(true) }}><Menu className="h-5 w-5" aria-hidden="true" /></button>
            <Link href="/dashboard" aria-label="Início da área de estudos" className="work-mobile-logo work-logo"><BrandLogo compact /></Link>
            <div className="work-breadcrumb"><span>{sectionLabel}</span><strong>{currentPage}</strong></div>
          </div>
          <div className="work-toolbar-actions">
            <Link href="/dashboard/novo" className="work-mobile-create brand-cta"><FilePlus2 className="h-4 w-4" aria-hidden="true" /><span>Criar</span></Link>
            <ThemeToggle />
          </div>
        </header>
        <main id="dashboard-content" ref={main} className="work-scroll dashboard-scrollbar" tabIndex={-1}>{children}</main>
      </div>
      <dialog id="work-mobile-nav" ref={dialog} onClose={() => setMobileOpen(false)} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }} aria-label="Menu da área de estudos" className="work-drawer">
        <div className="work-drawer-inner">
          <div className="work-drawer-head">{logo}<button type="button" autoFocus className="brand-icon-control" aria-label="Fechar menu" onClick={() => dialog.current?.close()}><X className="h-5 w-5" aria-hidden="true" /></button></div>
          <nav className="work-nav" aria-label="Menu móvel">{links}</nav>
          <button className="work-drawer-exit" type="button" onClick={signOut}><LogOut aria-hidden="true" /> Sair da conta</button>
        </div>
      </dialog>
    </div>
  )
}
