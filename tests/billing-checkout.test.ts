import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/billing/checkout/route'

const mock = vi.hoisted(() => ({ auth: vi.fn(), getConfig: vi.fn(), start: vi.fn() }))
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: mock.auth }))
vi.mock('@/lib/asaas-sandbox', () => ({ getAsaasSandboxConfig: mock.getConfig }))
vi.mock('@/lib/asaas-sandbox-checkout', () => ({ startAsaasSandboxCheckout: mock.start }))

function request(data: unknown) {
  return new NextRequest('http://localhost/api/billing/checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
}

describe('new billing checkout', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mock.auth.mockResolvedValue({ id: 'test-pilot' })
    mock.getConfig.mockReturnValue({ userId: 'test-pilot' })
  })

  it('requires authentication and returns no checkout URL', async () => {
    mock.auth.mockResolvedValue(null)
    const res = await POST(request({ billingInterval: 'MONTHLY', provider: 'ASAAS_SANDBOX' }))
    expect(res.status).toBe(401)
    expect(await res.json()).not.toHaveProperty('checkoutUrl')
    expect(mock.start).not.toHaveBeenCalled()
  })

  it('rejects previously used public purchase payloads even if legacy URLs are configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_NUVEMSHOP_PRO_MONTHLY_URL', 'https://legacy.example.test/monthly')
    vi.stubEnv('NEXT_PUBLIC_NUVEMSHOP_PRO_ANNUAL_URL', 'https://legacy.example.test/annual')
    try {
      for (const data of [{ billingInterval: 'MONTHLY' }, { billingInterval: 'ANNUAL' }, { planCode: 'MENSAL' }]) {
        const res = await POST(request(data))
        expect(res.status).toBe(503)
        expect(res.headers.get('cache-control')).toBe('no-store')
        expect(await res.json()).not.toHaveProperty('checkoutUrl')
      }
      expect(mock.start).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })

  it('only forwards the authenticated monthly Sandbox pilot', async () => {
    const checkoutUrl = 'https://sandbox.asaas.com/checkoutSession/show?id=test'
    mock.start.mockResolvedValue({ status: 201, body: { checkoutUrl } })
    const res = await POST(request({ billingInterval: 'MONTHLY', provider: 'ASAAS_SANDBOX' }))
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ checkoutUrl })
    expect(mock.start).toHaveBeenCalledOnce()
  })

  it('keeps the existing active-access restriction', async () => {
    mock.start.mockResolvedValue({ status: 409, body: { error: 'Assinatura existente.' } })
    const res = await POST(request({ billingInterval: 'MONTHLY', provider: 'ASAAS_SANDBOX' }))
    expect(res.status).toBe(409)
    expect(await res.json()).not.toHaveProperty('checkoutUrl')
  })
})
