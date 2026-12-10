import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/billing/status/route'

const mock = vi.hoisted(() => ({
  authenticate: vi.fn(),
  find: vi.fn(),
  update: vi.fn(),
  fetch: vi.fn(),
  disposition: vi.fn(),
  access: vi.fn(),
}))

vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: mock.authenticate }))
vi.mock('@/lib/prisma', () => ({ prisma: { subscription: { findUnique: mock.find, updateMany: mock.update } } }))
vi.mock('@/lib/nuvemshop', () => ({
  fetchNuvemshopOrder: mock.fetch, getNuvemshopOrderDisposition: mock.disposition,
}))
vi.mock('@/lib/plan-access', () => ({ getUserPlanAccess: mock.access }))

const old = () => ({
  id: 'sub-fixture',
  providerOrderId: 'order-before-renewal',
  provider: 'NUVEMSHOP',
  updatedAt: new Date(Date.now() - 61_000),
  currentPeriodEnd: new Date(Date.now() + 86_400_000),
  status: 'ACTIVE',
  planCode: 'PRO',
  billingInterval: 'MONTHLY',
})

function request(sync = true) {
  return new NextRequest(`http://localhost/api/billing/status${sync ? '?sync=1' : ''}`)
}

describe('billing status reconciliation with a synthetic provider', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mock.authenticate.mockResolvedValue({ id: 'user-fixture' })
    mock.access.mockResolvedValue({ monthlyQuizLimit: 10 })
    mock.fetch.mockResolvedValue({})
  })

  it('returns 401 without touching payment data when the session expires', async () => {
    mock.authenticate.mockResolvedValue(null)
    expect((await GET(request())).status).toBe(401)
    expect(mock.find).not.toHaveBeenCalled()
    expect(mock.fetch).not.toHaveBeenCalled()
  })

  it('does not reconcile without an explicit sync or a known order', async () => {
    mock.find.mockResolvedValueOnce(old()).mockResolvedValueOnce(null)
    const existing = await GET(request(false))
    const absent = await GET(request())
    expect(existing.headers.get('Cache-Control')).toBe('no-store')
    expect((await absent.json()).active).toBe(false)
    expect(mock.fetch).not.toHaveBeenCalled()
  })

  it('keeps paid access until the period end on an ordinary cancellation', async () => {
    const before = old()
    mock.find.mockResolvedValueOnce(before).mockResolvedValueOnce({ ...before, status: 'CANCELED' })
    mock.disposition.mockReturnValue('CANCELED')
    mock.update.mockResolvedValue({ count: 1 })
    const result = await (await GET(request())).json()
    expect(mock.update).toHaveBeenCalledWith({
      where: { id: before.id, providerOrderId: before.providerOrderId, updatedAt: before.updatedAt },
      data: { status: 'CANCELED', currentPeriodEnd: before.currentPeriodEnd, canceledAt: expect.any(Date) },
    })
    expect(result).toMatchObject({ active: true, status: 'CANCELED', synchronized: true, syncWarning: null })
  })

  it('uses the current subscription when another renewal wins the update', async () => {
    const before = old()
    mock.find.mockResolvedValueOnce(before).mockResolvedValueOnce({ ...before, providerOrderId: 'new-renewal' })
    mock.disposition.mockReturnValue('REVOKED')
    mock.update.mockResolvedValue({ count: 0 })
    const result = await (await GET(request())).json()
    expect(mock.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: before.id, providerOrderId: before.providerOrderId, updatedAt: before.updatedAt },
    }))
    expect(result).toMatchObject({ active: true, status: 'ACTIVE', synchronized: false })
  })

  it('keeps the known state and returns a generic warning if provider sync fails', async () => {
    mock.find.mockResolvedValue(old())
    mock.fetch.mockRejectedValue(new Error('Synthetic provider failure detail'))
    const result = await (await GET(request())).json()
    expect(result).toMatchObject({ active: true, synchronized: false, syncWarning: 'NUVEMSHOP_SYNC_FAILED' })
    expect(mock.update).not.toHaveBeenCalled()
  })
})
