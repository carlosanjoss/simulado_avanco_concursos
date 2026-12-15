'use client'

import { useCallback, useEffect, useState } from 'react'
import { Search, Shield, Trash2, UserCheck, UserX, RotateCcw, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers'
import AdminEngagementPanels from './AdminEngagementPanels'

type ManagedUser = {
  id: string
  email: string
  name: string | null
  isAdmin: boolean
  accountStatus: 'ACTIVE' | 'SUSPENDED'
  createdAt: string
  lastLoginAt: string | null
  monthlyUsage: number
  _count: { simulados: number; tentativas: number }
}

export default function AdminUsersClient() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const loadUsers = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const response = await fetch(`/api/admin/users?page=${page}&q=${encodeURIComponent(query)}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar os usuários')
      setUsers(data.users)
      setPages(data.pagination.pages)
      setTotal(data.pagination.total)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Erro ao carregar usuários')
    } finally {
      setLoading(false)
    }
  }, [page, query])

  useEffect(() => { void loadUsers() }, [loadUsers])

  async function runAction(id: string, body: object, successMessage: string) {
    setBusyId(id)
    try {
      const response = await fetch(`/api/admin/users/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Ação não concluída')
      toast.success(successMessage)
      await loadUsers()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Ação não concluída')
    } finally {
      setBusyId(null)
    }
  }

  async function deleteUser(user: ManagedUser) {
    const confirmation = window.prompt(`Para excluir definitivamente ${user.name || user.email}, digite o e-mail completo:`)
    if (confirmation === null) return
    setBusyId(user.id)
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmEmail: confirmation }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível excluir o usuário')
      toast.success('Usuário e dados relacionados excluídos')
      if (data.warning) toast.warning('Conta excluída, mas a limpeza vetorial precisa ser verificada')
      await loadUsers()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível excluir o usuário')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="brand-study work-page work-admin-users mx-auto max-w-7xl p-4 pb-10 sm:p-6 lg:p-7">
      <header className="work-section-banner flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="brand-kicker">Administração</p>
          <h1 className="brand-section-title !text-[clamp(1.9rem,4vw,2.8rem)]">Usuários</h1>
          <p className="brand-muted mt-1">Controle acessos, funções, consumo e exclusão de contas.</p>
        </div>
        <label className="relative block w-full lg:w-96">
          <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
          <input aria-label="Buscar por nome ou e-mail" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Buscar por nome ou e-mail" className="w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] py-3 pl-11 pr-4 outline-none focus:ring-2 focus:ring-blue-600" />
        </label>
      </header>

      <nav className="study-jumps mt-6" aria-label="Gestão de usuários"><a href="#admin-accounts">Contas cadastradas</a><a href="#admin-feedback">Feedback de questões</a></nav>
      <section id="admin-accounts" className="brand-card mt-5 overflow-hidden !p-0">
        <div className="px-6 py-5 border-b border-[var(--av-line)]">
          <h2 className="text-xl font-extrabold tracking-tight">Contas cadastradas</h2>
          {users.length > 0 && <p id="account-table-note" className="admin-table-note">Deslize a tabela para ver as ações da conta.</p>}
          <p className="text-sm brand-muted">{total} usuário{total === 1 ? '' : 's'} no total</p>
        </div>
        <div role="region" aria-label="Tabela de contas cadastradas" aria-describedby={users.length > 0 ? 'account-table-note' : undefined} tabIndex={0} className="dashboard-scrollbar max-h-[min(52vh,560px)] overflow-auto">
          <table className="w-full min-w-[1050px] text-sm"><caption className="sr-only">Contas cadastradas e ações administrativas</caption>
            <thead className="sticky top-0 z-10 bg-[var(--av-soft)] text-left brand-muted">
              <tr>
                <th className="px-5 py-3">Usuário</th>
                <th className="px-5 py-3">Acesso</th>
                <th className="px-5 py-3">Uso</th>
                <th className="px-5 py-3">Atividade</th>
                <th className="px-5 py-3">Cadastro / acesso</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--av-line)]">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-12 text-start brand-muted">Carregando usuários...</td></tr>
              ) : loadError ? (
                <tr><td colSpan={6} className="p-6"><p className="brand-ui-inline-error" role="alert">{loadError}</p><button type="button" className="brand-cta brand-secondary mt-3" onClick={() => void loadUsers()}>Tentar novamente</button></td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-12 text-start brand-muted">Nenhum usuário encontrado.</td></tr>
              ) : (
                users.map((user) => {
                  const disabled = busyId === user.id
                  const isSelf = currentUser?.id === user.id
                  return (
                    <tr key={user.id} className="align-top hover:bg-[var(--av-paper)]">
                      <td className="px-5 py-4">
                        <p className="font-bold">{user.name || 'Sem nome'} {isSelf && <span className="text-xs text-[var(--av-blue)]">(você)</span>}</p>
                        <p className="text-xs brand-muted">{user.email}</p>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${user.accountStatus === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                            {user.accountStatus === 'ACTIVE' ? 'Ativo' : 'Suspenso'}
                          </span>
                          {user.isAdmin && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[var(--av-blue)]">Admin</span>}
                        </div>
                      </td>
                      <td className="px-5 py-4"><strong>{user.monthlyUsage}</strong> gerações no mês</td>
                      <td className="px-5 py-4">
                        <p>{user._count.simulados} simulados</p>
                        <p className="text-xs brand-muted">{user._count.tentativas} tentativas</p>
                      </td>
                      <td className="px-5 py-4">
                        <p>{new Date(user.createdAt).toLocaleDateString('pt-BR')}</p>
                        <p className="text-xs brand-muted">Último acesso: {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString('pt-BR') : 'nunca'}</p>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button disabled={disabled || isSelf} onClick={() => runAction(user.id, { action: 'set-status', status: user.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }, user.accountStatus === 'ACTIVE' ? 'Usuário suspenso' : 'Usuário reativado')} className="admin-action" title={user.accountStatus === 'ACTIVE' ? 'Suspender' : 'Reativar'}>{user.accountStatus === 'ACTIVE' ? <UserX /> : <UserCheck />}</button>
                          <button disabled={disabled || isSelf} onClick={() => runAction(user.id, { action: 'set-role', isAdmin: !user.isAdmin }, user.isAdmin ? 'Acesso administrativo removido' : 'Usuário promovido a administrador')} className="admin-action" title={user.isAdmin ? 'Remover admin' : 'Tornar admin'}><Shield /></button>
                          <button disabled={disabled} onClick={() => runAction(user.id, { action: 'reset-usage' }, 'Uso mensal zerado')} className="admin-action" title="Zerar uso mensal"><RotateCcw /></button>
                          <button disabled={disabled} onClick={() => runAction(user.id, { action: 'revoke-sessions' }, 'Sessões revogadas')} className="admin-action" title="Revogar sessões"><LogOut /></button>
                          <button disabled={disabled || isSelf} onClick={() => deleteUser(user)} className="admin-action text-red-700 hover:bg-red-50" title="Excluir definitivamente"><Trash2 /></button>
                        </div>
                      </td>
                    </tr>
                                      )
                                    })
                                  )}
                                </tbody>
          </table>
        </div>
        <div className="px-5 py-4 border-t border-[var(--av-line)] flex items-center justify-between">
          <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="brand-cta brand-secondary !px-2 sm:!px-4">Anterior</button>
          <span className="text-sm brand-muted">Página {page} de {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="brand-cta brand-secondary !px-2 sm:!px-4">Próxima</button>
        </div>
      </section>

      <div id="admin-feedback"><AdminEngagementPanels /></div>

      <style jsx>{`
        .admin-action {
          display: inline-flex;
          width: 2.35rem;
          height: 2.35rem;
          align-items: center;
          justify-content: center;
          border-radius: 0.6rem;
          border: 1px solid var(--av-line);
          background: var(--av-surface);
        }
        .admin-action:hover {
          background: var(--av-soft);
        }
        .admin-action:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }
        .admin-action :global(svg) {
          width: 1rem;
          height: 1rem;
        }
      `}
      </style>
    </div>
  )
}
