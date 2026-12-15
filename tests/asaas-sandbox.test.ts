import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as checkout } from '@/app/api/billing/checkout/route'
import { POST as webhook } from '@/app/api/webhooks/asaas/route'
import { getAsaasSandboxConfig } from '@/lib/asaas-sandbox'

type Row = Record<string, unknown>
type Where = Record<string, unknown>
type Criteria = { where: Where; data: Row }
const state = vi.hoisted(() => ({
  auth: vi.fn(), fetch: vi.fn(), protection: vi.fn(), payments: [] as Record<string, unknown>[],
  subscriptions: [] as Record<string, unknown>[], sequence: 0,
}))

function matches(row: Row, where: Where) {
  return Object.entries(where).every(([k, v]) => {
    if (v === undefined) return true
    if (v instanceof Date) return row[k] instanceof Date && row[k].getTime() === v.getTime()
    if (v && typeof v === 'object' && 'in' in v && Array.isArray(v.in)) return v.in.includes(row[k])
    if (v && typeof v === 'object' && 'gte' in v && v.gte instanceof Date) return row[k] instanceof Date && row[k] >= v.gte
    return row[k] === v
  })
}
function table(rows: Row[]) {
  const find = ({ where }: { where: Where }) => rows.find((r) => matches(r, where)) ?? null
  const create = ({ data }: { data: Row }) => {
    const row = { id: `row_${++state.sequence}`, createdAt: new Date(), updatedAt: new Date(), ...data }
    rows.push(row); return row
  }
  const update = ({ where, data }: Criteria) => {
    const index = rows.findIndex((r) => matches(r, where))
    if (index < 0) throw new Error('MISSING_MOCK_RECORD')
    rows[index] = { ...rows[index], ...data, updatedAt: new Date() }
    return rows[index]
  }
  return { findUnique: find, findFirst: find, create, update,
    findMany: ({ where }: { where: Where }) => rows.filter((row) => matches(row, where)),
    count: ({ where }: { where: Where }) => rows.filter((row) => matches(row, where)).length,
    updateMany: ({ where, data }: Criteria) => ({ count: find({ where }) ? (update({ where, data }), 1) : 0 }),
    upsert: ({ where, create: insert, update: patch }: { where: Where; create: Row; update: Row }) =>
      find({ where }) ? update({ where, data: patch }) : create({ data: insert }),
  }
}
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: state.auth }))
vi.mock('@/lib/prisma', () => {
  const models = { paymentEvent: table(state.payments), subscription: table(state.subscriptions) }
  return { prisma: { ...models, $queryRaw: state.protection, $transaction: async (fn: (tx: typeof models) => Promise<unknown>) => fn(models) } }
})

const userId = 'synthetic_student'
const apiKey = '$aact_hmlg_synthetic_fixture_not_real'
const token = 'sandbox_webhook_fixture_token_not_real'
const environment = {
  ASAAS_SANDBOX_ENABLED: '1', ASAAS_SANDBOX_USER_ID: userId, ASAAS_API_KEY: apiKey,
  ASAAS_SANDBOX_WEBHOOK_TOKEN: token, ASAAS_SANDBOX_APP_ORIGIN: 'https://homologacao.example.test',
  ASAAS_SANDBOX_PRICE_CENTS: '2490', DATABASE_URL: 'postgresql://test@127.0.0.1/fake',
}
const time = new Date('2026-12-10T15:00:00.000Z')
const checkoutReq = (body: Row) => new NextRequest('https://example.test/api/billing/checkout', { method: 'POST', body: JSON.stringify(body) })
const webhookReq = (body: Row, webhookToken = token) => new NextRequest('https://example.test/api/webhooks/asaas', {
  method: 'POST', body: JSON.stringify(body), headers: { 'asaas-access-token': webhookToken },
})

function sample(id: string, dueDate: string, status = 'CONFIRMED', extra: Row = {}) {
  return { id, dueDate, status, billingType: 'CREDIT_CARD', value: 24.90, subscription: 'sub_fixture', customer: 'cus_fixture', ...extra }
}
const json = (v: unknown, status = 200) => Response.json(v, { status })
const start = () => checkout(checkoutReq({ provider: 'ASAAS_SANDBOX', billingInterval: 'MONTHLY' }))
const canonical = new Map<string, Row>()
let canonicalSub = 'ACTIVE'

describe('Asaas sandbox through the billing and webhook entry points', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(time)
    for (const [k, v] of Object.entries(environment)) vi.stubEnv(k, v)
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('NEXT_PUBLIC_NUVEMSHOP_PRO_MONTHLY_URL', 'https://loja.example.test/normal')
    state.payments.length = 0
    state.subscriptions.length = 0
    canonical.clear()
    canonicalSub = 'ACTIVE'
    state.auth.mockResolvedValue({ id: userId })
    state.protection.mockReset().mockResolvedValue([{ protected: true }])
    state.fetch.mockReset().mockImplementation(async (input: URL) => {
      expect(input.origin).toBe('https://api-sandbox.asaas.com')
      if (input.pathname === '/v3/checkouts') return json({ id: 'checkout_fixture', link: 'https://live.invalid' })
      if (input.pathname === '/v3/subscriptions/sub_fixture') return json({ id: 'sub_fixture', status: canonicalSub })
      if (input.pathname === '/v3/payments') throw new Error('Payment listing unavailable')
      const row = canonical.get(input.pathname.split('/').at(-1)!)
      return row ? json(row) : json({}, 404)
    })
    vi.stubGlobal('fetch', state.fetch)
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers() })

  it('allows only the opted-in monthly synthetic account and never production', async () => {
    state.auth.mockResolvedValueOnce({ id: 'other' })
    expect((await start()).status).toBe(404)
    expect((await checkout(checkoutReq({ provider: 'ASAAS_SANDBOX', billingInterval: 'ANNUAL' }))).status).toBe(404)
    vi.stubEnv('VERCEL_ENV', 'production')
    expect((await start()).status).toBe(404)
    expect((await webhook(webhookReq({ id: 'fake_event', event: 'CHECKOUT_PAID' }))).status).toBe(404)
    expect(state.fetch).not.toHaveBeenCalled()
  })

  it('only allows the isolated Kamatera sandbox with a matching origin', () => {
    const sandbox = { ...environment, NODE_ENV: 'production' as const, KAMATERA_STAGE: 'sandbox',
      NEXT_PUBLIC_APP_URL: environment.ASAAS_SANDBOX_APP_ORIGIN,
      DATABASE_URL: 'postgresql://avanco_app@sandbox-db:5432/postgres' }
    expect(getAsaasSandboxConfig(sandbox)?.priceCents).toBe(2490)
    expect(getAsaasSandboxConfig({ ...sandbox, KAMATERA_STAGE: 'production' })).toBeNull()
    expect(getAsaasSandboxConfig({ ...sandbox, NEXT_PUBLIC_APP_URL: 'https://other.test' })).toBeNull()
    expect(getAsaasSandboxConfig({ ...sandbox, DATABASE_URL: sandbox.DATABASE_URL.replace('sandbox-db', 'db') })).toBeNull()
  })
  it('requires an isolated database even for previews', () => {
    const prod = { ...environment, NODE_ENV: 'production' as const, VERCEL_ENV: 'production' }
    const preview = { ...prod, VERCEL_ENV: 'preview', ASAAS_SANDBOX_DATABASE_PROJECT_REF: 'xgcktasesgsdederinjp' }
    expect(getAsaasSandboxConfig(prod)).toBeNull()
    expect(getAsaasSandboxConfig({ ...environment, NODE_ENV: 'test', ASAAS_API_KEY: '$aact_prod_synthetic_fixture_not_real' })).toBeNull()
    expect(getAsaasSandboxConfig(preview)).toBeNull()
    expect(getAsaasSandboxConfig({ ...preview, DATABASE_URL: 'postgresql://postgres@db.ytbyklrpopkwqpttcgap.supabase.co/test' })).toBeNull()
    expect(getAsaasSandboxConfig({ ...preview, DATABASE_URL: 'postgresql://postgres.xgcktasesgsdederinjp@fake.pooler.supabase.com/test' })?.priceCents).toBe(2490)
  })

  it('does not send a checkout or acknowledge a valid webhook while the ledger is unprotected', async () => {
    state.protection.mockResolvedValue([{ protected: false }])
    expect((await start()).status).toBe(503)
    expect((await webhook(webhookReq({ id: 'evt_denied', event: 'CHECKOUT_PAID', checkout: { id: 'checkout_fixture' } }))).status).toBe(503)
    expect(state.fetch).not.toHaveBeenCalled()
    expect(state.payments).toHaveLength(0)
  })

  it('persists a user-bound reference and reuses the same test session; does not fall back to a public provider', async () => {
    const first = await start()
    expect(first.status).toBe(201)
    const second = await start()
    expect(second.status).toBe(200)
    expect(await first.json()).toMatchObject({ checkoutUrl: 'https://sandbox.asaas.com/checkoutSession/show?id=checkout_fixture' })
    expect(await second.json()).toMatchObject({ duplicate: true })
    expect(state.fetch).toHaveBeenCalledTimes(1)
    const params = state.fetch.mock.calls[0][1]
    expect(JSON.parse(params.body)).toMatchObject({
      billingTypes: ['CREDIT_CARD'], chargeTypes: ['RECURRENT'], externalReference: state.payments[0].eventKey,
      subscription: { cycle: 'MONTHLY', nextDueDate: '2026-12-10' }, items: [{ value: 24.9 }],
    })
    expect(state.payments[0]).toMatchObject({ userId, providerOrderId: 'checkout_fixture' })
    expect(state.subscriptions).toHaveLength(0)
    const normal = await checkout(checkoutReq({ billingInterval: 'MONTHLY' }))
    expect(normal.status).toBe(503)
    expect(await normal.json()).not.toHaveProperty('checkoutUrl')
    expect(state.fetch).toHaveBeenCalledTimes(1)
  })

  it('fails closed on missing token, wrong canonical amount, and lost/ambiguous session', async () => {
    state.fetch.mockRejectedValueOnce(new Error('Timeout'))
    expect((await start()).status).toBe(503)
    expect((await start()).status).toBe(503)
    expect(state.fetch).toHaveBeenCalledTimes(1)
    expect((await webhook(webhookReq({ id: 'evt_bad', event: 'CHECKOUT_PAID', checkout: { id: 'checkout_fixture' } }, 'wrong'))).status).toBe(401)
    state.payments[0].providerOrderId = 'checkout_fixture'
    canonical.set('pay_one', sample('pay_one', '2026-12-10', 'CONFIRMED', { value: 1, checkoutSession: 'checkout_fixture' }))
    expect((await webhook(webhookReq({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_one' } }))).status).toBe(200)
    expect(state.subscriptions).toHaveLength(0)
  })

  it('only unlocks canonical card payments, deduplicates cross-events and preserves paid cancellation', async () => {
    expect((await start()).status).toBe(201)
    const checkoutEvent = { id: 'evt_37260be8159d4472b4458d3de13efc2d&15370', event: 'CHECKOUT_PAID', checkout: { id: 'checkout_fixture' } }
    expect((await webhook(webhookReq(checkoutEvent))).status).toBe(200)
    expect(state.fetch).toHaveBeenCalledTimes(1)
    expect(state.subscriptions).toHaveLength(0)
    expect(state.payments.filter((r) => r.eventType === 'CHECKOUT_PAID')).toEqual([
      expect.objectContaining({ userId, status: 'PROCESSED', providerOrderId: 'checkout_fixture' }),
    ])
    canonical.set('pay_one', sample('pay_one', '2026-12-10', 'CONFIRMED', { checkoutSession: 'checkout_fixture', email: 'other@example.test' }))
    expect((await webhook(webhookReq(checkoutEvent))).status).toBe(200)
    expect(state.subscriptions).toHaveLength(0)
    expect((await webhook(webhookReq({ id: 'evt_2', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_one' } }))).status).toBe(200)
    const originalPaidAt = state.subscriptions[0].lastPaidAt
    expect((await webhook(webhookReq(checkoutEvent))).status).toBe(200)
    expect(state.payments.filter((r) => r.eventType === 'CHECKOUT_PAID')).toHaveLength(1)
    expect(state.subscriptions[0]).toMatchObject({ userId, status: 'ACTIVE', lastPaidAt: originalPaidAt, currentPeriodEnd: new Date('2027-01-10T03:00:00Z') })
    expect(state.payments.filter((r) => r.eventType === 'asaas:payment')).toHaveLength(1)
    canonical.set('pay_renewal', sample('pay_renewal', '2027-01-10'))
    expect((await webhook(webhookReq({ id: 'evt_3', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_renewal' } }))).status).toBe(200)
    expect(state.subscriptions[0].currentPeriodEnd).toEqual(new Date('2027-02-10T03:00:00Z'))
    canonicalSub = 'INACTIVE'
    expect((await webhook(webhookReq({ id: 'evt_4', event: 'SUBSCRIPTION_INACTIVATED', subscription: { id: 'sub_fixture' } }))).status).toBe(200)
    expect(state.subscriptions[0]).toMatchObject({ status: 'CANCELED', currentPeriodEnd: new Date('2027-02-10T03:00:00Z') })
    canonical.set('pay_renewal', sample('pay_renewal', '2027-01-10', 'REFUNDED'))
    expect((await webhook(webhookReq({ id: 'evt_5', event: 'PAYMENT_REFUNDED', payment: { id: 'pay_renewal' } }))).status).toBe(200)
    expect(state.subscriptions[0].currentPeriodEnd).toEqual(new Date('2027-01-10T03:00:00Z'))
    canonical.set('pay_renewal', sample('pay_renewal', '2027-01-10'))
    expect((await webhook(webhookReq({ id: 'evt_6', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_renewal' } }))).status).toBe(200)
    expect(state.subscriptions[0].currentPeriodEnd).toEqual(new Date('2027-01-10T03:00:00Z'))
    canonical.set('pay_one', sample('pay_one', '2026-12-10', 'REFUNDED'))
    expect((await webhook(webhookReq({ id: 'evt_7', event: 'PAYMENT_REFUNDED', payment: { id: 'pay_one' } }))).status).toBe(200)
    expect(state.subscriptions[0].currentPeriodEnd).toEqual(new Date(0))
  })

  it('rejects a missing checkout ID and ignores a valid event for an unrelated checkout', async () => {
    expect((await start()).status).toBe(201)
    expect((await webhook(webhookReq({ id: 'evt_missing_checkout', event: 'CHECKOUT_PAID' }))).status).toBe(400)
    expect((await webhook(webhookReq({ id: 'evt_other_checkout', event: 'CHECKOUT_PAID', checkout: { id: 'checkout_other' } }))).status).toBe(200)
    expect(state.payments.filter((r) => r.eventType === 'CHECKOUT_PAID')).toHaveLength(0)
    expect(state.subscriptions).toHaveLength(0)
    expect(state.fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps an actual payment failure retryable after a checkout ACK', async () => {
    expect((await start()).status).toBe(201)
    const event = { id: 'evt_checkout_first', event: 'CHECKOUT_PAID', checkout: { id: 'checkout_fixture' } }
    const paid = { id: 'evt_delayed_payment', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_delayed' } }
    expect((await webhook(webhookReq(event))).status).toBe(200)
    canonical.set('pay_delayed', sample('pay_delayed', '2026-12-10', 'PENDING', { checkoutSession: 'checkout_fixture' }))
    const failed = await webhook(webhookReq(paid))
    expect(failed.status).toBe(503)
    expect(failed.headers.get('Retry-After')).toBe('30')
    expect(state.subscriptions).toHaveLength(0)
    canonical.set('pay_delayed', sample('pay_delayed', '2026-12-10', 'CONFIRMED', { checkoutSession: 'checkout_fixture' }))
    expect((await webhook(webhookReq(paid))).status).toBe(200)
    expect((await webhook(webhookReq(paid))).status).toBe(200)
    expect(state.subscriptions).toHaveLength(1)
    expect(state.payments.filter((r) => r.eventType === 'asaas:payment')).toHaveLength(1)
  })

  it('never alters an existing Nuvemshop subscription', async () => {
    const legacy = { userId, provider: 'NUVEMSHOP', providerOrderId: 'old', status: 'CANCELED', currentPeriodEnd: new Date(0) }
    state.subscriptions.push(legacy)
    expect((await start()).status).toBe(409)
    canonical.set('pay_one', sample('pay_one', '2026-12-10'))
    expect((await webhook(webhookReq({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_one' } }))).status).toBe(200)
    expect(state.subscriptions).toEqual([legacy])
  })
})
