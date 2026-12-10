'use client'

import { FormEvent, useEffect, useState } from 'react'
import { toast } from 'sonner'
import DashboardShell from '@/components/dashboard/DashboardShell'
import { useAuth } from '@/components/providers'
import { useRouter } from 'next/navigation'

export default function ProfilePage() {
  const { user, refresh } = useAuth()
  const router = useRouter()
  const [name, setName] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordMismatch, setPasswordMismatch] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteEmail, setDeleteEmail] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => { setName(user?.name || '') }, [user?.name])

  async function updateName(event: FormEvent) {
    event.preventDefault(); setSaving(true)
    try {
      const response = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update-name', name }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error)
      await refresh(); toast.success('Nome atualizado')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível atualizar') } finally { setSaving(false) }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    setPasswordMismatch(newPassword !== confirmPassword)
    if (newPassword !== confirmPassword) { document.getElementById('profile-confirm-password')?.focus(); return }
    setSaving(true)
    try {
      const response = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'change-password', currentPassword, newPassword }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error)
      toast.success('Senha alterada. Entre novamente.'); router.push('/sign-in'); router.refresh()
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível alterar a senha') } finally { setSaving(false) }
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault()
    if (!window.confirm('Esta ação exclui permanentemente simulados, tentativas e dados da conta. Deseja continuar?')) return
    setDeleting(true)
    try {
      const response = await fetch('/api/account/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: deletePassword, confirmEmail: deleteEmail }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error)
      router.push('/'); router.refresh()
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível excluir a conta') } finally { setDeleting(false) }
  }

  const fieldClass = 'min-h-11 w-full rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-2 text-[var(--av-ink)]'
  return (
    <DashboardShell>
      <div className="brand-study work-page work-profile mx-auto max-w-5xl p-4 pb-12 sm:p-6 lg:p-8">
        <header className="mb-6">
          <p className="brand-kicker">SUA CONTA</p>
          <h1 className="brand-section-title">Perfil</h1>
          <p className="brand-muted mt-3 text-lg">Atualize seus dados e sua senha de acesso.</p>
        </header>
        <div className="work-profile-frame"><nav className="work-index" aria-label="Configurações de conta"><p>Configurações</p><a href="#dados-pessoais">Dados pessoais</a><a href="#alterar-senha">Segurança</a><a href="#seus-dados">Seus dados</a><a href="#excluir-conta">Excluir conta</a></nav><div className="work-profile-layout grid items-start gap-5">
          <form id="dados-pessoais" onSubmit={updateName} className="brand-card space-y-4 !shadow-none">
            <h2 className="text-xl font-extrabold">Dados pessoais</h2>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="profile-name">Nome</label>
              <input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} required className={fieldClass} />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="profile-email">E-mail</label>
              <input id="profile-email" value={user?.email || ''} readOnly className={fieldClass + ' opacity-75'} />
            </div>
            <button disabled={saving} className="brand-cta">Salvar dados</button>
          </form>

          <form id="alterar-senha" onSubmit={changePassword} className="brand-card space-y-4 !shadow-none">
            <h2 className="text-xl font-extrabold">Alterar senha</h2>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="profile-current-password">Senha atual</label>
              <input id="profile-current-password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Senha atual" required autoComplete="current-password" className={fieldClass} />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="profile-new-password">Nova senha</label>
              <input id="profile-new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Nova senha (mínimo de 8 caracteres)" minLength={8} required autoComplete="new-password" className={fieldClass} />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="profile-confirm-password">Confirmar nova senha</label>
              <input id="profile-confirm-password" type="password" aria-invalid={passwordMismatch || undefined} aria-describedby={passwordMismatch ? "profile-password-error" : undefined} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setPasswordMismatch(false) }} placeholder="Confirmar nova senha" minLength={8} required autoComplete="new-password" className={fieldClass} />
            </div>
            {passwordMismatch && <p id="profile-password-error" role="alert" className="brand-ui-inline-error text-sm">As novas senhas não coincidem.</p>}
            <button disabled={saving} className="brand-cta brand-secondary">Alterar senha</button>
          </form>

          <section id="seus-dados" className="brand-card !shadow-none">
            <h2 className="text-xl font-extrabold">Seus dados</h2>
            <p className="brand-muted mt-2 text-base">Baixe uma cópia em JSON dos dados da sua conta, simulados, tentativas e histórico de uso.</p>
            <a href="/api/account/export" className="brand-cta brand-secondary mt-4">Exportar meus dados</a>
          </section>

          <form id="excluir-conta" onSubmit={deleteAccount} className="brand-card space-y-4 !border-red-300 !shadow-none dark:!border-red-400">
            <div>
              <h2 className="text-xl font-extrabold text-red-800 dark:text-red-300">Excluir conta</h2>
              <p className="brand-muted mt-2 text-base">A exclusão é permanente. Assinaturas ativas precisam ser canceladas antes pelo suporte.</p>
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="profile-delete-email">Confirme seu e-mail</label>
              <input id="profile-delete-email" type="email" value={deleteEmail} onChange={(event) => setDeleteEmail(event.target.value)} placeholder={'Digite ' + (user?.email || 'seu e-mail') + ' para confirmar'} required className={fieldClass} />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="profile-delete-password">Senha atual para exclusão</label>
              <input id="profile-delete-password" type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} placeholder="Senha atual" required autoComplete="current-password" className={fieldClass} />
            </div>
            <button disabled={deleting} className="inline-flex min-h-11 items-center rounded-lg bg-red-700 px-4 py-2 text-left font-bold text-white hover:bg-red-800 disabled:opacity-50">{deleting ? 'Excluindo...' : 'Excluir minha conta definitivamente'}</button>
          </form>
        </div>
      </div>
    </div>
    </DashboardShell>
  )
}
