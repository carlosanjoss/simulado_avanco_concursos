import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

export const ASAAS_SANDBOX = 'ASAAS_SANDBOX'
export const CHECKOUT_MINUTES = 20
const API_ORIGIN = 'https://api-sandbox.asaas.com'
const CHECKOUT_ORIGIN = 'https://sandbox.asaas.com'
export const asaasId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const secret = z.string().trim().min(24).max(512)
const productionProject = 'ytbyklrpopkwqpttcgap'

export function getAsaasSandboxConfig(env: NodeJS.ProcessEnv = process.env) {
  const kamateraSandbox = env.KAMATERA_STAGE === 'sandbox' && !env.VERCEL_ENV
    && env.NEXT_PUBLIC_APP_URL === env.ASAAS_SANDBOX_APP_ORIGIN
  if (env.ASAAS_SANDBOX_ENABLED !== '1' || env.VERCEL_ENV === 'production'
    || (env.NODE_ENV === 'production' && env.VERCEL_ENV !== 'preview' && !kamateraSandbox)) return null
  const parsed = z.object({
    ASAAS_API_KEY: secret.refine((key) => key.startsWith('$aact_hmlg_')),
    ASAAS_SANDBOX_WEBHOOK_TOKEN: secret,
    ASAAS_SANDBOX_USER_ID: asaasId,
    ASAAS_SANDBOX_PRICE_CENTS: z.literal('2490').transform(Number),
    ASAAS_SANDBOX_APP_ORIGIN: z.string().url(),
    ASAAS_SANDBOX_DATABASE_PROJECT_REF: z.string().regex(/^[a-z0-9]{20}$/).optional(),
    DATABASE_URL: z.string().url(),
  }).safeParse(env)
  if (!parsed.success) return null
  const v = parsed.data
  const app = new URL(v.ASAAS_SANDBOX_APP_ORIGIN)
  const db = new URL(v.DATABASE_URL)
  if (app.protocol !== 'https:' || app.username || app.password || app.pathname !== '/' || app.search || app.hash
    || !['postgresql:', 'postgres:'].includes(db.protocol) || db.hostname.includes(productionProject)
    || db.username.includes(productionProject) || v.ASAAS_API_KEY === v.ASAAS_SANDBOX_WEBHOOK_TOKEN) return null
  const ref = v.ASAAS_SANDBOX_DATABASE_PROJECT_REF
  const local = env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
  const isolated = ref && ref !== productionProject && (
    db.hostname === `db.${ref}.supabase.co`
    || (db.hostname.endsWith('.pooler.supabase.com') && db.username === `postgres.${ref}`)
  )
  if (kamateraSandbox) {
    if (db.hostname !== 'sandbox-db' || db.username !== 'avanco_app'
      || db.pathname !== '/postgres' || db.port !== '5432' || db.search || db.hash) return null
  } else if (!local && !isolated) return null
  return {
    apiKey: v.ASAAS_API_KEY, webhookToken: v.ASAAS_SANDBOX_WEBHOOK_TOKEN,
    userId: v.ASAAS_SANDBOX_USER_ID, priceCents: v.ASAAS_SANDBOX_PRICE_CENTS,
    appOrigin: app.origin,
  }
}

export type AsaasSandboxConfig = NonNullable<ReturnType<typeof getAsaasSandboxConfig>>

export function authenticAsaasWebhook(config: AsaasSandboxConfig, received: string | null) {
  if (!received) return false
  const expected = Buffer.from(config.webhookToken)
  const candidate = Buffer.from(received)
  return expected.length === candidate.length && timingSafeEqual(expected, candidate)
}

export function asaasCheckoutUrl(id: string) {
  const url = new URL('/checkoutSession/show', CHECKOUT_ORIGIN)
  url.searchParams.set('id', asaasId.parse(id))
  return url.href
}

export class AsaasApiError extends Error {
  constructor(readonly status: number) {
    super('ASAAS_SANDBOX_REQUEST_FAILED')
  }
}

export async function callAsaas(config: AsaasSandboxConfig, path: string, data?: unknown) {
  // Paths below are server-defined; URL values from provider responses are never followed.
  const url = new URL(path, API_ORIGIN)
  if (url.origin !== API_ORIGIN || !url.pathname.startsWith('/v3/')) throw new Error('ASAAS_SANDBOX_BAD_PATH')
  const response = await fetch(url, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { access_token: config.apiKey, 'user-agent': 'Avanco-Simulados-Sandbox/1.0',
      accept: 'application/json', ...(data === undefined ? {} : { 'content-type': 'application/json' }) },
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000),
  })
  if (!response.ok) throw new AsaasApiError(response.status)
  return await response.json() as unknown
}

export function asaasToday(now = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
  return f.format(now)
}

export async function createAsaasCheckout(config: AsaasSandboxConfig, reference: string) {
  const dashboard = `${config.appOrigin}/dashboard/assinatura?sandbox=asaas&payment=`
  const result = await callAsaas(config, '/v3/checkouts', {
    billingTypes: ['CREDIT_CARD'], chargeTypes: ['RECURRENT'], minutesToExpire: CHECKOUT_MINUTES,
    externalReference: reference,
    callback: { successUrl: dashboard + 'pending', cancelUrl: dashboard + 'failure', expiredUrl: dashboard + 'failure' },
    items: [{ name: 'Avanço Simulados Pro (Sandbox)', description: 'Simulação de assinatura mensal', quantity: 1, value: config.priceCents / 100 }],
    subscription: { cycle: 'MONTHLY', nextDueDate: asaasToday() },
  })
  return z.object({ id: asaasId }).parse(result).id
}

const paymentSchema = z.object({
  id: asaasId, status: z.string(), billingType: z.string(), value: z.number(),
  customer: asaasId.nullish(), subscription: asaasId.nullish(), checkoutSession: asaasId.nullish(),
  externalReference: z.string().nullish(), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  originalDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
})
export type AsaasPayment = z.infer<typeof paymentSchema>

export async function readAsaasPayment(config: AsaasSandboxConfig, id: string) {
  const result = paymentSchema.parse(await callAsaas(config, `/v3/payments/${asaasId.parse(id)}`))
  if (result.id !== id) throw new Error('ASAAS_SANDBOX_BAD_PAYMENT')
  return result
}
