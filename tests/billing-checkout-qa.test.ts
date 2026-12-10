import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/billing/checkout/route'

const mock = vi.hoisted(() => ({ auth: vi.fn(), getConfig: vi.fn(), start: vi.fn() }))
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: mock.auth }))
vi.mock('@/lib/asaas-sandbox', () => ({ getAsaasSandboxConfig: mock.getConfig }))
vi.mock('@/lib/asaas-sandbox-checkout', () => ({ startAsaasSandboxCheckout: mock.start }))

const body = { provider: 'ASAAS_SANDBOX', billingInterval: 'MONTHLY' }
function request(payload: unknown = body) {
  return new NextRequest('http://localhost/api/billing/checkout', {
    method: 'POST', body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  })
}

describe('isolated checkout failures', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mock.auth.mockResolvedValue({ id: 'pilot' })
    mock.getConfig.mockReturnValue({ userId: 'pilot' })
  })

  it('rejects invalid JSON and providers', async () => {
    expect((await POST(request('{'))).status).toBe(400)
    expect((await POST(request({ ...body, provider: 'NUVEMSHOP' }))).status).toBe(400)
    expect(mock.start).not.toHaveBeenCalled()
  })

  it('rejects annual and conflicting checkout requests', async () => {
    expect((await POST(request({ ...body, billingInterval: 'ANNUAL' }))).status).toBe(404)
    expect((await POST(request({ ...body, planCode: 'ANNUAL' }))).status).toBe(404)
    expect(mock.start).not.toHaveBeenCalled()
  })

  it('rejects the wrong user and missing Sandbox configuration', async () => {
    mock.auth.mockResolvedValueOnce({ id: 'not-pilot' })
    expect((await POST(request())).status).toBe(404)
    mock.getConfig.mockReturnValue(null)
    expect((await POST(request())).status).toBe(404)
    expect(mock.start).not.toHaveBeenCalled()
  })

  it('does not expose provider or framework details on failure', async () => {
    mock.start.mockRejectedValue(new Error('internal detail'))
    const res = await POST(request())
    expect(res.status).toBe(503)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const text = await res.text()
    expect(text).not.toContain('internal detail')
    expect(text).not.toContain('checkoutUrl')
  })
})
