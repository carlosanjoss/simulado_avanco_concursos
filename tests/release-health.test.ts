import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/health/route'

const mock = vi.hoisted(() => ({
  query: vi.fn(),
  providers: vi.fn(),
  email: vi.fn(),
  sandbox: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({ prisma: { $queryRaw: mock.query } }))
vi.mock('@/lib/ai-providers', () => ({ getProviderConfiguration: mock.providers }))
vi.mock('@/lib/email', () => ({ isEmailConfigured: mock.email }))
vi.mock('@/lib/asaas-sandbox', () => ({ getAsaasSandboxConfig: mock.sandbox }))

describe('free release readiness', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_URL', 'https://synthetic.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    vi.stubEnv('SUPABASE_SECRET_KEY', 'synthetic')
    vi.stubEnv('JWT_SECRET', 'synthetic-test-secret-longer-than-32')
    vi.stubEnv('SENTRY_DSN', '')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')
    mock.query.mockResolvedValue([{ '?column?': 1 }])
    mock.providers.mockReturnValue([{ id: 'openrouter', configured: true }])
    mock.email.mockReturnValue(true)
    mock.sandbox.mockReturnValue(null)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('reports 200 with public checkout and monitoring intentionally absent', async () => {
    const result = await GET()
    expect(result.status).toBe(200)
    expect(result.headers.get('cache-control')).toBe('no-store')
    expect(await result.json()).toMatchObject({
      status: 'healthy', billingMode: 'disabled', missingRequired: [],
      checks: { database: true, supabase: true, auth: true, openrouter: true, email: true, billing: false, monitoring: false },
    })
  })
  it('reports 503 when transactional email is not configured', async () => {
    mock.email.mockReturnValue(false)
    const result = await GET()
    expect(result.status).toBe(503)
    expect(await result.json()).toMatchObject({
      status: 'degraded', billingMode: 'disabled', missingRequired: ['email'], checks: { email: false },
    })
  })
  it('reports 503 when the database query fails while still reporting a configured Sandbox', async () => {
    mock.query.mockRejectedValue(new Error('synthetic database error'))
    mock.sandbox.mockReturnValue({ userId: 'pilot' })
    const result = await GET()
    expect(result.status).toBe(503)
    expect(await result.json()).toMatchObject({
      status: 'degraded', billingMode: 'asaas-sandbox', missingRequired: ['database'],
      checks: { database: false, billing: true, monitoring: false },
    })
  })
  it('reports monitoring configuration separately from availability', async () => {
    vi.stubEnv('SENTRY_DSN', 'https://synthetic.invalid/dsn')
    const result = await GET()
    expect(result.status).toBe(200)
    expect(await result.json()).toMatchObject({
      status: 'healthy', billingMode: 'disabled', checks: { billing: false, monitoring: true },
    })
  })
})
