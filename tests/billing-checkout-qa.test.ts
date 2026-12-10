import { Prisma } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/billing/checkout/route'

const mock = vi.hoisted(() => ({
  authenticate: vi.fn(), subscription: vi.fn(), find: vi.fn(), count: vi.fn(), create: vi.fn(),
}))

vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: mock.authenticate }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    subscription: { findUnique: mock.subscription },
    paymentEvent: { findUnique: mock.find, count: mock.count, create: mock.create },
  },
}))

const url = 'https://checkout.example.test/placeholder'
const request = (key = 'synthetic-checkout', body = JSON.stringify({ billingInterval: 'MONTHLY' })) =>
  new NextRequest('http://localhost/api/billing/checkout', {
    method: 'POST', body, headers: { 'content-type': 'application/json', 'idempotency-key': key },
  })

describe('checkout initiation without an external payment provider', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('NEXT_PUBLIC_NUVEMSHOP_PRO_MONTHLY_URL', url)
    mock.authenticate.mockResolvedValue({ id: 'synthetic-user' })
    mock.subscription.mockResolvedValue(null)
    mock.find.mockResolvedValue(null)
    mock.count.mockResolvedValue(0)
    mock.create.mockResolvedValue({})
  })
  afterEach(() => vi.unstubAllEnvs())

  it('returns the same server key and configured URL on a normal retry, without another write', async () => {
    const first = await POST(request())
    const original = await first.json()
    mock.find.mockResolvedValue({ eventKey: original.idempotencyKey })
    const second = await POST(request())
    expect(first.status).toBe(201)
    expect(second.status).toBe(200)
    expect(second.headers.get('cache-control')).toBe('no-store')
    expect(await second.json()).toMatchObject({ checkoutUrl: url, duplicate: true, idempotencyKey: original.idempotencyKey })
    expect(mock.create).toHaveBeenCalledTimes(1)
  })

  it('returns recovery metadata when another identical request writes first', async () => {
    mock.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Synthetic duplicate', {
      code: 'P2002', clientVersion: 'test',
    }))
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ checkoutUrl: url, duplicate: true })
  })

  it('rejects already-active subscriptions and unavailable configuration without new writes', async () => {
    mock.subscription.mockResolvedValueOnce({ status: 'ACTIVE', currentPeriodEnd: null })
    expect((await POST(request())).status).toBe(409)
    vi.stubEnv('NEXT_PUBLIC_NUVEMSHOP_PRO_MONTHLY_URL', '')
    expect((await POST(request())).status).toBe(503)
    expect(mock.create).not.toHaveBeenCalled()
  })

  it('rejects invalid payloads and applies the ordinary retry cap without opening checkout', async () => {
    expect((await POST(request('synthetic-checkout', '{'))).status).toBe(400)
    mock.count.mockResolvedValue(5)
    expect((await POST(request())).status).toBe(429)
    expect(mock.create).not.toHaveBeenCalled()
  })
})
