import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  configured: vi.fn(), limit: vi.fn(), user: vi.fn(), token: vi.fn(), send: vi.fn(),
}))
vi.mock('@/lib/email', () => ({ isEmailConfigured: mocks.configured, sendVerificationEmail: mocks.send }))
vi.mock('@/lib/auth-rate-limit', () => ({ checkAuthRateLimit: mocks.limit, getRequestIp: () => '192.0.2.55' }))
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: mocks.user } } }))
vi.mock('@/lib/account-tokens', () => ({ createAccountToken: mocks.token }))

import { POST } from '@/app/api/auth/resend-verification/route'

function request() {
  return new NextRequest('http://localhost/api/auth/resend-verification', {
    method: 'POST', body: JSON.stringify({ email: ' Aluno@Example.com ' }),
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.configured.mockReturnValue(true)
  mocks.limit.mockResolvedValue(true)
  mocks.token.mockResolvedValue('test-token')
  mocks.send.mockResolvedValue({ sent: true, transport: 'smtp' })
})

it('returns the same response whether an eligible account exists or not', async () => {
  mocks.user.mockResolvedValueOnce({ id: '123', email: 'aluno@example.com', accountStatus: 'ACTIVE' }).mockResolvedValueOnce(null)
  expect(await (await POST(request())).json()).toEqual(await (await POST(request())).json())
  expect(mocks.send).toHaveBeenCalledWith({ to: "aluno@example.com", token: "test-token" })
  expect(mocks.send).toHaveBeenCalledOnce()
})

it('reports environment-wide transport unavailability without looking up the email', async () => {
  mocks.configured.mockReturnValue(false)
  expect((await POST(request())).status).toBe(503)
  expect(mocks.user).not.toHaveBeenCalled()
  expect(mocks.token).not.toHaveBeenCalled()
})

it('limits resend by IP before looking up the account', async () => {
  mocks.limit.mockResolvedValue(false)
  expect((await POST(request())).status).toBe(200)
  expect(mocks.limit).toHaveBeenCalledWith('verify-ip:192.0.2.55')
  expect(mocks.user).not.toHaveBeenCalled()
})
