import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  countUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  findInvite: vi.fn(),
  useInvite: vi.fn(),
  checkLimit: vi.fn(),
  createAccountToken: vi.fn(),
  sendVerificationEmail: vi.fn(),
  isEmailConfigured: vi.fn(),
  hashPassword: vi.fn(),
  createToken: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: (operation: (tx: unknown) => unknown) => operation({
      user: { findUnique: mocks.findUser, count: mocks.countUsers, create: mocks.createUser, update: mocks.updateUser },
      pendingInvite: { findUnique: mocks.findInvite, updateMany: mocks.useInvite },
    }),
  },
}))
vi.mock('@/lib/auth-rate-limit', () => ({
  getRequestIp: () => '192.0.2.55',
  checkAuthRateLimit: mocks.checkLimit,
}))
vi.mock('@/lib/auth', () => ({
  hashPassword: mocks.hashPassword,
  createToken: mocks.createToken,
  setAuthCookie: () => 'auth=test; HttpOnly',
}))
vi.mock('@/lib/account-tokens', () => ({ createAccountToken: mocks.createAccountToken }))
vi.mock('@/lib/email', () => ({ sendVerificationEmail: mocks.sendVerificationEmail, isEmailConfigured: mocks.isEmailConfigured }))

import { POST } from '@/app/api/auth/signup/route'

const user = { id: 'user-1', email: 'aluno@example.com', tokenVersion: 0, isAdmin: false, emailVerifiedAt: null }

function request(body: Record<string, unknown> = {}) {
  return new NextRequest('http://localhost/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ' Aluno@Example.com ', password: 'senha-teste-123', name: 'Aluno', termsAccepted: true, ...body }),
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.findUser.mockResolvedValue(null)
  mocks.countUsers.mockResolvedValue(12)
  mocks.createUser.mockResolvedValue(user)
  mocks.checkLimit.mockResolvedValue(true)
  mocks.createAccountToken.mockResolvedValue('verification-token')
  mocks.isEmailConfigured.mockReturnValue(true)
  mocks.sendVerificationEmail.mockResolvedValue({ sent: true })
  mocks.hashPassword.mockResolvedValue('password-hash')
})

describe('cadastro público', () => {
  it('cria uma conta sem convite e exige confirmação por e-mail antes de criar sessão', async () => {
    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ verificationRequired: true })
    expect(response.headers.has('Set-Cookie')).toBe(false)
    expect(mocks.findInvite).not.toHaveBeenCalled()
    expect(mocks.createUser).toHaveBeenCalledWith({ data: expect.objectContaining({
      email: user.email, isAdmin: false, emailVerifiedAt: null, password: 'password-hash',
    }) })
    expect(mocks.checkLimit).toHaveBeenNthCalledWith(1, '192.0.2.55:aluno@example.com')
    expect(mocks.checkLimit).toHaveBeenNthCalledWith(2, 'signup-ip:192.0.2.55')
    expect(mocks.createAccountToken).toHaveBeenCalledWith(user.id, 'VERIFY_EMAIL', 86_400_000)
    expect(mocks.sendVerificationEmail).toHaveBeenCalledWith({ to: user.email, token: 'verification-token' })
    expect(mocks.createToken).not.toHaveBeenCalled()
  })

  it('informa a falha de envio sem liberar sessão', async () => {
    mocks.sendVerificationEmail.mockResolvedValue({ sent: false })
    const response = await POST(request())
    expect(await response.json()).toEqual({ verificationRequired: true })
    expect(response.headers.has('Set-Cookie')).toBe(false)
  })

  it('mantém a conta pendente sem gerar token quando o transporte não está configurado', async () => {
    mocks.isEmailConfigured.mockReturnValue(false)
    const response = await POST(request())
    expect(await response.json()).toEqual({ verificationRequired: true })
    expect(response.headers.has('Set-Cookie')).toBe(false)
    expect(mocks.createAccountToken).not.toHaveBeenCalled()
    expect(mocks.sendVerificationEmail).not.toHaveBeenCalled()
  })

  it('limita tentativas pelo IP, antes do hash e sem envio de e-mail', async () => {
    mocks.checkLimit.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const response = await POST(request())
    expect(response.status).toBe(429)
    expect(mocks.hashPassword).not.toHaveBeenCalled()
    expect(mocks.sendVerificationEmail).not.toHaveBeenCalled()
  })

  it.each([
    { password: '1234567' },
    { password: 'é'.repeat(37) },
    { password: ['12345678'] },
    { email: 'a'.repeat(248) + '@example.com' },
    { termsAccepted: false },
  ])('rejeita entrada inválida antes de hashear', async (invalid) => {
    expect((await POST(request(invalid))).status).toBe(400)
    expect(mocks.hashPassword).not.toHaveBeenCalled()
  })

  it('aceita um convite legado apenas para o destinatário', async () => {
    mocks.findInvite.mockResolvedValue({ id: 'invite-1', email: user.email, expiresAt: new Date(Date.now() + 60_000), used: false })
    mocks.findUser.mockResolvedValue({ ...user, password: null })
    mocks.updateUser.mockResolvedValue({ ...user, emailVerifiedAt: new Date() })
    mocks.useInvite.mockResolvedValue({ count: 1 })
    const response = await POST(request({ token: 'valid-invite' }))
    expect(response.status).toBe(200)
    expect(response.headers.has('Set-Cookie')).toBe(true)
    expect(mocks.useInvite).toHaveBeenCalledOnce()
    expect(mocks.sendVerificationEmail).not.toHaveBeenCalled()

    const mismatch = await POST(request({ email: 'outra@example.com', token: 'valid-invite' }))
    expect(mismatch.status).toBe(400)
    expect(mocks.updateUser).toHaveBeenCalledOnce()
  })

  it('não sobrescreve uma conta legada pré-cadastrada sem o convite dela', async () => {
    mocks.findUser.mockResolvedValue({ ...user, password: null })
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ verificationRequired: true })
    mocks.findUser.mockResolvedValue({ ...user, password: 'existing' })
    const existing = await POST(request())
    expect(existing.status).toBe(response.status)
    expect(await existing.json()).toEqual({ verificationRequired: true })
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })
})
