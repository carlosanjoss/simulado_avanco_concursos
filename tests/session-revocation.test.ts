import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createHash } from 'node:crypto'

const m = vi.hoisted(() => ({ findUnique: vi.fn(), upsert: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: m.findUnique }, authToken: { upsert: m.upsert } } }))

import { POST as signOut } from '@/app/api/auth/signout/route'
import { createToken } from '@/lib/auth'
import { getAuthenticatedUserFromCookie } from '@/lib/server-auth'

beforeEach(() => {
  process.env.JWT_SECRET = 'fixture-secret-with-over-thirty-two-characters'
  vi.resetAllMocks()
})

it('revokes only the signed-out session and clears the cookie after revocation persists', async () => {
  const user = { id: 'user-1', email: 'student@example.com', accountStatus: 'ACTIVE', tokenVersion: 0, isAdmin: false }
  const claims = { userId: user.id, email: user.email, tokenVersion: 0, isAdmin: false }
  const first = await createToken(claims)
  const second = await createToken(claims)
  const revoked = new Set<string>()
  m.upsert.mockImplementation(async ({ create }) => { revoked.add(create.tokenHash) })
  m.findUnique.mockImplementation(async ({ where }) =>
    revoked.has(where.authTokens?.none.tokenHash) ? null : user)
  const firstCookie = 'auth_token=' + first
  const secondCookie = 'auth_token=' + second
  expect(first).not.toBe(second)
  const request = new NextRequest('http://localhost/api/auth/signout', { method: 'POST', headers: { cookie: firstCookie } })
  const response = await signOut(request)
  expect(response.status).toBe(200)
  expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
  expect(m.upsert.mock.calls[0][0].create).toMatchObject({
    purpose: 'REVOKED_SESSION', userId: user.id, tokenHash: createHash('sha256').update(first).digest('hex'),
  })
  await expect(getAuthenticatedUserFromCookie(firstCookie)).resolves.toBeNull()
  await expect(getAuthenticatedUserFromCookie(secondCookie)).resolves.toMatchObject({ id: user.id })
})

it('does not claim logout or clear the cookie when revocation storage fails', async () => {
  m.findUnique.mockResolvedValue({ id: 'user-1' })
  m.upsert.mockRejectedValue(new Error('storage unavailable'))
  const token = await createToken({ userId: 'user-1', email: 'student@example.com', tokenVersion: 0, isAdmin: false })
  const res = await signOut(new NextRequest('http://localhost/api/auth/signout', { method: 'POST', headers: { cookie: 'auth_token=' + token } }))
  expect(res.status).toBe(503)
  expect(res.headers.get('set-cookie')).toBeNull()
})
