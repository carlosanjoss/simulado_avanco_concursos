'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers'
import { useState, useRef, useEffect } from 'react'
import { BarChart3, BookOpen, CalendarCheck2, CalendarDays, ChevronDown, CreditCard, FilePlus2, FileSearch, Files, Home, LibraryBig, LogOut, Menu, NotebookTabs, ReceiptText, Scale, UserRound, Users, X } from 'lucide-react'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

const navigationSections = [
  { label: 'Visão geral', items: [
    { href: '/dashboard', label: 'Início', icon: Home },
    { href: '/dashboard/hoje', label: 'Meu plano diário', icon: CalendarCheck2 },
    { href: '/dashboard/relatorios', label: 'Desempenho', icon: BarChart3 },
  ] },
  { label: 'Estudo', items: [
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

export default function DashboardShell({ children, focusMode = false }: { children: React.ReactNode; focusMode?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, isLoading, refresh } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openDropdown, setOpenDropdown] = useState<'study' | 'admin' | 'account' | null>(null)

  const studyDropdownRef = useRef<HTMLDivElement>(null)
  const adminDropdownRef = useRef<HTMLDivElement>(null)
  const accountDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (!studyDropdownRef.current?.contains(target) && openDropdown === 'study') {
        setOpenDropdown(null)
      }
      if (!adminDropdownRef.current?.contains(target) && openDropdown === 'admin') {
        setOpenDropdown(null)
      }
      if (!accountDropdownRef.current?.contains(target) && openDropdown === 'account') {
        setOpenDropdown(null)
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpenDropdown(null)
      setMobileOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [openDropdown])

  const toggleDropdown = (dropdown: 'study' | 'admin' | 'account') => {
    setOpenDropdown(prev => prev === dropdown ? null : dropdown)
  }

  const closeAllDropdowns = () => { setOpenDropdown(null); setMobileOpen(false) }

  const handleSignOut = async () => {
    await fetch('/api/auth/signout', { method: 'POST' })
    await refresh()
    router.push('/')
    router.refresh()
  }

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard'
    const path = href.split('#')[0]
    return path !== '/dashboard' && pathname.startsWith(path)
  }

  const visibleSections = user?.isAdmin
    ? [...navigationSections, { label: 'Administração', items: [
      { href: '/dashboard/admin/usuarios', label: 'Gerenciar usuários', icon: Users },
      { href: '/dashboard/admin/financeiro', label: 'Assinaturas', icon: ReceiptText },
      { href: '/dashboard/admin/curadoria', label: 'Curadoria', icon: Scale },
    ] }]
    : navigationSections
  const mainItems = [
    navigationSections[0].items[0],
    navigationSections[0].items[1],
    navigationSections[1].items[0],
    navigationSections[0].items[2],
  ]
  const studyItems = [navigationSections[1].items[1], navigationSections[1].items[2], navigationSections[1].items[3], navigationSections[1].items[4], navigationSections[1].items[5]]
  const accountItems = navigationSections[2].items
  const adminItems = user?.isAdmin ? visibleSections.find((section) => section.label === 'Administração')?.items || [] : []
  const studyActive = studyItems.some((item) => isActive(item.href))
  const adminActive = adminItems.some((item) => isActive(item.href))

  const navLink = ({ href, label, icon: Icon }: typeof mainItems[number], mobile = false) => {
    const active = isActive(href)
    return <Link key={href} href={href} aria-current={active ? 'page' : undefined} onClick={closeAllDropdowns} className={`${mobile ? 'flex items-center gap-3 rounded-xl px-4 py-3' : 'inline-flex items-center gap-2 rounded-lg px-3 py-2'} brand-nav-item text-sm font-bold transition-colors`}><Icon className="h-4 w-4 shrink-0" /><span>{label}</span></Link>
  }

  if (isLoading) {
    return (
      <div className="brand-study flex min-h-screen items-center justify-center" role="status" aria-label="Carregando painel">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent" />
      </div>
    )
  }

  if (!user) {
    return null
  }

  if (focusMode) {
    return (
      <div className="brand-study min-h-screen">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between brand-app-header px-4 sm:px-8">
          <Link href="/dashboard" aria-label="Voltar ao dashboard"><BrandLogo compact /></Link>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-xs font-black uppercase tracking-[0.14em] text-blue-700">Modo simulado</span>
            <ThemeToggle />
            <button onClick={handleSignOut} className="p-2 rounded-lg text-slate-700 hover:bg-slate-100" aria-label="Sair">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>
        <main>{children}</main>
      </div>
    )
  }

  return (
    <div className="brand-study flex h-dvh min-w-0 flex-col overflow-hidden">
      <a className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-[var(--av-surface)] focus:p-3" href="#dashboard-content">Ir para o conteúdo</a>
      <header className="relative z-30 flex h-[72px] shrink-0 items-center brand-app-header px-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-[1440px] items-center gap-5">
          <Link href="/dashboard" className="shrink-0" aria-label="Ir para o dashboard"><BrandLogo compact /></Link>

          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 xl:flex" aria-label="Navegação principal">
            {mainItems.map((item) => navLink(item))}
            <div ref={studyDropdownRef} className="relative">
              <button type="button" className="brand-nav-item flex items-center gap-1.5 px-3 py-2 text-sm font-bold" onClick={() => toggleDropdown('study')} aria-expanded={openDropdown === 'study'} data-section-active={studyActive}>Estudar <ChevronDown className="h-4 w-4" aria-hidden="true" /></button>
              {openDropdown === 'study' && <div className="absolute left-0 top-[calc(100%+10px)] z-50 w-60 brand-nav-panel p-2">{studyItems.map((item) => navLink(item, true))}</div>}
            </div>
            {adminItems.length > 0 && (
            <div ref={adminDropdownRef} className="relative">
              <button type="button" className="brand-nav-item flex items-center gap-1.5 px-3 py-2 text-sm font-bold" onClick={() => toggleDropdown('admin')} aria-expanded={openDropdown === 'admin'} data-section-active={adminActive}>Administração <ChevronDown className="h-4 w-4" aria-hidden="true" /></button>
              {openDropdown === 'admin' && <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-64 brand-nav-panel p-2">{adminItems.map((item) => navLink(item, true))}</div>}
            </div>
            )}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Link href="/dashboard/novo" className="brand-cta brand-shell-create gap-2" onClick={closeAllDropdowns}><FilePlus2 className="h-4 w-4" /> Criar simulado</Link>
            <ThemeToggle />
            <div ref={accountDropdownRef} className="relative hidden xl:block">
              <button type="button" className="brand-icon-control px-1.5" aria-label="Abrir menu da conta" aria-expanded={openDropdown === 'account'} onClick={() => toggleDropdown('account')}>
                <span className="brand-label !bg-[var(--av-action)] !text-white">{user.name?.[0]?.toUpperCase() || user.email[0].toUpperCase()}</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
              {openDropdown === 'account' && <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-64 brand-nav-panel p-2">
                <div className="border-b border-slate-100 px-3 py-2.5"><p className="truncate text-sm font-bold text-slate-800">{user.name || 'Estudante'}</p><p className="truncate text-xs text-slate-400">{user.email}</p></div>
                {accountItems.map((item) => navLink(item, true))}
                <button onClick={handleSignOut} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-red-600 transition hover:bg-red-50"><LogOut className="h-4 w-4" /> Sair</button>
              </div>}
            </div>
            <button type="button" onClick={() => setMobileOpen((open) => !open)} className="brand-icon-control xl:!hidden" aria-expanded={mobileOpen} aria-controls="mobile-navigation" aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}>{mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
          </div>
        </div>
      </header>

      {mobileOpen && <nav id="mobile-navigation" aria-label="Menu móvel" className="brand-nav-panel brand-mobile-nav absolute inset-x-0 top-[72px] z-20 !rounded-none p-4 xl:hidden">
        <div className="mx-auto grid max-w-4xl gap-1 sm:grid-cols-2">
          <Link href="/dashboard/novo" onClick={closeAllDropdowns} className="flex items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-black text-amber-950 sm:hidden"><FilePlus2 className="h-4 w-4" /> Criar simulado</Link>
          {[...mainItems, ...studyItems, ...accountItems, ...adminItems].map((item) => navLink(item, true))}
          <button onClick={handleSignOut} className="flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold text-red-600 transition hover:bg-red-50"><LogOut className="h-4 w-4" /> Sair</button>
        </div>
      </nav>}

      <main id="dashboard-content" className="dashboard-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</main>
    </div>
  )
}
