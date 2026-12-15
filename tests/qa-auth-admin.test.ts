import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({ transactionOptions: vi.fn(), account: vi.fn(), session: vi.fn(), admin: vi.fn(), token: vi.fn(), limit: vi.fn(), list: vi.fn(), count: vi.fn(), invites: vi.fn(), deleteUser: vi.fn(), vector: vi.fn(), verify: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => {
  const db = { user: { findUnique: m.account, findMany: m.list, count: m.count, delete: m.deleteUser }, authToken: { findUnique: m.token }, pendingInvite: { findMany: m.invites }, $executeRaw: m.vector }
  return { prisma: { ...db, $transaction: (operation: (tx: typeof db) => unknown, options: unknown) => { m.transactionOptions(options); return operation(db) } } }
})
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: m.session, getAdminUser: m.admin }))
vi.mock('@/lib/auth-rate-limit', () => ({ getRequestIp: () => '192.0.2.5', checkAuthRateLimit: m.limit }))
vi.mock('@/lib/account-tokens', () => ({ hashAccountToken: () => 'fixture-digest' }))
vi.mock('@/lib/auth', () => ({ verifyPassword: m.verify, clearAuthCookie: () => '' }))
vi.mock('@/lib/supabase-admin', () => ({ getSupabaseAdmin: m.vector }))
vi.mock('@/lib/email', () => ({ buildInviteUrl: vi.fn(), isEmailConfigured: vi.fn(), sendInviteEmail: vi.fn() }))
import { GET as me } from '@/app/api/auth/me/route'
import { POST as signIn } from '@/app/api/auth/signin/route'
import { POST as reset } from '@/app/api/auth/reset-password/route'
import { GET as listUsers } from '@/app/api/admin/users/route'
import { POST as invite } from '@/app/api/admin/invite/route'
import { DELETE as deleteManagedUser } from '@/app/api/admin/users/[id]/route'
import { DELETE as deleteAccount } from '@/app/api/account/delete/route'

function request(route: string, method = 'GET', body?: string) {
  return new NextRequest('http://localhost/api/' + route, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body }) })
}
beforeEach(() => {
  vi.resetAllMocks()
  m.admin.mockResolvedValue({ id: 'fixture-admin' })
  m.list.mockResolvedValue([])
  m.count.mockResolvedValue(0)
  m.invites.mockResolvedValue([])
})

describe('auth: erros de serviço, tipos e limites', () => {
  it('mantém o contrato de sessão ausente, sem cache', async () => {
    m.session.mockResolvedValue(null)
    const response = await me(request('auth/me'))
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(await response.json()).toEqual({ user: null })
  })
  it('não representa indisponibilidade como logout confirmado', async () => {
    m.session.mockRejectedValue(new Error('temporary dependency failure'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await me(request('auth/me'))
      expect(response.status).toBe(503)
      expect(await response.json()).not.toHaveProperty('user')
    } finally { log.mockRestore() }
  })
  it.each(['{', 'null', '{"email":"não é e-mail","password":"teste"}', '{"email":"user@example.com","password":1234}'])('rejeita login inválido sem consultar o banco', async (body) => {
    expect((await signIn(request('auth/signin', 'POST', body))).status).toBe(400)
    expect(m.account).not.toHaveBeenCalled()
  })
  it('normaliza espaços e maiúsculas sem emitir cookie para conta inexistente', async () => {
    m.limit.mockResolvedValue(true)
    m.account.mockResolvedValue(null)
    const response = await signIn(request('auth/signin', 'POST', JSON.stringify({ email: ' User@Example.com ', password: 'fixture-password' })))
    expect(response.status).toBe(401)
    expect(m.account).toHaveBeenCalledWith({ where: { email: 'user@example.com' } })
    expect(response.headers.has('set-cookie')).toBe(false)
  })
  it('checks independent origin and account login budgets before authentication', async () => {
    m.limit.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const response = await signIn(request('auth/signin', 'POST', JSON.stringify({ email: 'User@Example.com', password: 'fixture' })))
    expect(response.status).toBe(429)
    expect(m.limit.mock.calls).toEqual([['signin-ip:192.0.2.5'], ['signin-account:user@example.com']])
    expect(m.account).not.toHaveBeenCalled()
  })
  it('mede a senha nova em bytes, não em caracteres', async () => {
    const res = await reset(request('auth/reset-password', 'POST', JSON.stringify({ token: 'fixture-token-for-test', password: 'é'.repeat(37) })))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ error: expect.stringContaining('72 bytes') })
    expect(m.token).not.toHaveBeenCalled()
  })
})

describe('admin: contratos e dependências', () => {
  it.each(['0', '-1', '1.5', 'Infinity', '1e9', '9007199254740992'])('recusa a página inválida %s antes de consultar a lista', async (page) => {
    expect((await listUsers(request('admin/users?page=' + page))).status).toBe(400)
    expect(m.list).not.toHaveBeenCalled()
  })
  it('calcula paginação normal e não lista quando a sessão não tem administração', async () => {
    expect((await listUsers(request('admin/users?page=2'))).status).toBe(200)
    expect(m.list).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20 }))
    m.list.mockClear()
    m.admin.mockResolvedValue(null)
    expect((await listUsers(request('admin/users'))).status).toBe(403)
    expect(m.list).not.toHaveBeenCalled()
  })
  it('lista usuários sem consultar ou retornar convites no cadastro aberto', async () => {
    const response = await listUsers(request('admin/users'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ users: [], pagination: { page: 1, pageSize: 20, total: 0, pages: 1 } })
    expect(m.invites).not.toHaveBeenCalled()
  })
  it('mantém tipos estritos em opções de convite e confirmação', async () => {
    expect((await invite(request('admin/invite', 'POST', JSON.stringify({ email: 'test@example.com', preview: 'false' })))).status).toBe(400)
    expect((await deleteManagedUser(request('admin/users/other', 'DELETE', '{"confirmEmail":123}'), { params: Promise.resolve({ id: 'other' }) })).status).toBe(400)
    expect(m.account).not.toHaveBeenCalled()
  })
  it('não apaga a conta após uma falha simulada do serviço de materiais', async () => {
    m.session.mockResolvedValue({ id: 'fixture-user', email: 'test@example.com' })
    m.account.mockResolvedValue({ id: 'fixture-user', password: 'dummy', isAdmin: false, subscription: null, accountStatus: 'ACTIVE' })
    m.verify.mockResolvedValue(true)
    m.vector.mockRejectedValue(new Error('temporarily unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await deleteAccount(request('account/delete', 'DELETE', '{"password":"dummy","confirmEmail":"test@example.com"}'))
      expect(response.status).toBe(503)
      expect(m.deleteUser).not.toHaveBeenCalled()
      expect(m.transactionOptions).toHaveBeenCalledWith({ isolationLevel: 'Serializable' })
      expect(response.headers.has('set-cookie')).toBe(false)
    } finally { log.mockRestore() }
  })
})
