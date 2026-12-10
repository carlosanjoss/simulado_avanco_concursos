import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/webhooks/nuvemshop/route'

const state = vi.hoisted(() => ({
  findSubscription: vi.fn(), applySubscription: vi.fn(), writeEvent: vi.fn(), verify: vi.fn(), fetchOrder: vi.fn(),
}))
vi.mock('@/lib/prisma', () => {
  const models = {
    user: { findUnique: vi.fn(async () => ({ id: 'synthetic-user' })) },
    subscription: { findUnique: state.findSubscription, updateMany: state.applySubscription },
    paymentEvent: {
      create: vi.fn(async () => ({ id: 'synthetic-event' })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: state.writeEvent,
    },
  }
  return { prisma: { ...models, $transaction: async (fn: (tx: typeof models) => Promise<unknown>) => fn(models) } }
})
vi.mock('@/lib/nuvemshop', () => ({
  fetchNuvemshopOrder: state.fetchOrder,
  getNuvemshopOrderDisposition: vi.fn(() => 'ACTIVE'),
  nextSubscriptionPeriodEnd: vi.fn(() => new Date('2030-01-02T03:00:00Z')),
  verifySecureNuvemshopWebhook: state.verify,
}))

function orderPaid() {
  return new NextRequest('http://localhost/api/webhooks/nuvemshop', {
    method: 'POST', body: JSON.stringify({ store_id: 'sandbox-store', event: 'order/paid', id: 'order-test' }),
  })
}

describe('historical-only legacy payment callbacks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.verify.mockReturnValue(true)
    state.fetchOrder.mockResolvedValue({ id: 'order-test', email: 'synthetic@example.test', plan: { planCode: 'PRO', billingInterval: 'MONTHLY', productId: 'legacy-product' } })
    state.applySubscription.mockResolvedValue({ count: 1 })
    state.writeEvent.mockResolvedValue({})
  })

  it.each([null, { id: 'active-asaas', provider: 'ASAAS_SANDBOX' }])('never grants new legacy access or overwrites another provider (%j)', async (existing) => {
    state.findSubscription.mockResolvedValue(existing)
    const res = await POST(orderPaid())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ignored: true })
    expect(state.applySubscription).not.toHaveBeenCalled()
    expect(state.writeEvent).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'IGNORED' }) }))
  })

  it('retains reconciliation of an already linked historical subscription', async () => {
    const updatedAt = new Date('2026-12-10T00:00:00Z')
    state.findSubscription.mockResolvedValue({ id: 'legacy-subscription', provider: 'NUVEMSHOP', updatedAt })
    const res = await POST(orderPaid())
    expect(res.status).toBe(200)
    expect(state.applySubscription).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'legacy-subscription', provider: 'NUVEMSHOP', updatedAt },
    }))
    expect(await res.json()).toMatchObject({ accountMatched: true })
  })
})
