import 'server-only'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  ASAAS_SANDBOX, AsaasApiError, asaasId, callAsaas, readAsaasCheckoutPayments, readAsaasPayment,
  type AsaasPayment, type AsaasSandboxConfig,
} from '@/lib/asaas-sandbox'
import { INTENT } from '@/lib/asaas-sandbox-checkout'
import { assertAsaasLedgerProtected } from '@/lib/asaas-sandbox-ledger'

const PAID = new Set(['CONFIRMED', 'RECEIVED'])
const REVERSED = new Set(['REFUNDED', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL'])
const PAYMENT_LEDGER = 'asaas:payment'
const paymentEvents = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_REFUNDED',
  'PAYMENT_PARTIALLY_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE',
  'PAYMENT_AWAITING_CHARGEBACK_REVERSAL'])
const subscriptionEvents = new Set(['SUBSCRIPTION_UPDATED', 'SUBSCRIPTION_INACTIVATED', 'SUBSCRIPTION_DELETED'])
const obj = z.object({ id: asaasId })
export const asaasNotification = z.object({
  id: z.string().regex(/^[A-Za-z0-9_&.:-]{1,196}$/), event: z.string().max(80), checkout: obj.optional(), payment: obj.optional(), subscription: obj.optional(),
})
type Notification = z.infer<typeof asaasNotification>

const periodSchema = z.object({ subscriptionId: asaasId, starts: z.string(), ends: z.string() })
type Period = z.infer<typeof periodSchema>

export function paymentPeriod(payment: AsaasPayment & { subscription: string }): Period {
  const day = payment.originalDueDate ?? payment.dueDate
  const start = new Date(day + 'T03:00:00.000Z')
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== day) throw new Error('ASAAS_BAD_DUE_DATE')
  const year = start.getUTCFullYear()
  const month = start.getUTCMonth()
  const end = new Date(Date.UTC(year, month + 1,
    Math.min(start.getUTCDate(), new Date(Date.UTC(year, month + 2, 0)).getUTCDate()), 3))
  return { subscriptionId: payment.subscription, starts: start.toISOString(), ends: end.toISOString() }
}

function readPeriod(metadata: string | null) {
  try { return periodSchema.parse(JSON.parse(metadata ?? '')) } catch { return null }
}

async function subscriptionState(config: AsaasSandboxConfig, id: string, deleted = false) {
  try {
    const current = z.object({ id: asaasId, status: z.enum(['ACTIVE', 'INACTIVE', 'EXPIRED']), deleted: z.boolean().optional() })
      .parse(await callAsaas(config, `/v3/subscriptions/${id}`))
    if (current.id !== id) throw new Error('ASAAS_BAD_SUBSCRIPTION')
    return current.deleted || current.status !== 'ACTIVE' ? 'CANCELED' : 'ACTIVE'
  } catch (err) {
    if (deleted && err instanceof AsaasApiError && err.status === 404) return 'CANCELED'
    throw err
  }
}

async function applyPayment(tx: Prisma.TransactionClient, config: AsaasSandboxConfig, payment: AsaasPayment, checkoutId?: string,
  initialState: 'ACTIVE' | 'CANCELED' = 'ACTIVE') {
  if (!payment.subscription || !payment.customer || payment.billingType !== 'CREDIT_CARD'
    || Math.round(payment.value * 100) !== config.priceCents) return false
  const current = await tx.subscription.findUnique({ where: { userId: config.userId } })
  if (current && current.provider !== ASAAS_SANDBOX) return false
  const same = current?.providerSubscriptionId === payment.subscription
  if (same && current?.providerCustomerId !== payment.customer) return false
  if (!same) {
    const origin = checkoutId ?? payment.checkoutSession
    if (!origin || (checkoutId && payment.checkoutSession && payment.checkoutSession !== checkoutId)) return false
    const intent = await tx.paymentEvent.findFirst({ where: {
      provider: ASAAS_SANDBOX, eventType: INTENT, userId: config.userId, providerOrderId: origin,
    } })
    if (!intent || (payment.externalReference?.startsWith('asaas:intent:') && payment.externalReference !== intent.eventKey)) return false
    if (current && (current.status !== 'CANCELED'
      || (current.currentPeriodEnd && current.currentPeriodEnd > new Date())
      || intent.createdAt <= (current.canceledAt ?? current.createdAt))) return false
    if (!PAID.has(payment.status)) return false
    // A previous payment key cannot be used to rebind an expired subscription.
    if (await tx.paymentEvent.findUnique({ where: { eventKey: `asaas:payment:${payment.id}` } })) return false
  }

  const eventKey = `asaas:payment:${payment.id}`
  const prior = await tx.paymentEvent.findUnique({ where: { eventKey } })
  const reversed = REVERSED.has(payment.status)
  if (!PAID.has(payment.status) && !reversed) return false
  if (prior && (prior.userId !== config.userId || prior.status === 'REFUNDED' || (!reversed && prior.status === 'PROCESSED'))) return true

  const period = paymentPeriod({ ...payment, subscription: payment.subscription })
  const change = { status: reversed ? 'REFUNDED' : 'PROCESSED', processedAt: new Date() }
  await tx.paymentEvent.upsert({ where: { eventKey }, create: {
    ...change, eventKey, eventType: PAYMENT_LEDGER, userId: config.userId, provider: ASAAS_SANDBOX,
    providerOrderId: payment.id, metadata: JSON.stringify(period),
  }, update: change })

  const entries = await tx.paymentEvent.findMany({ where: {
    userId: config.userId, provider: ASAAS_SANDBOX, eventType: PAYMENT_LEDGER, status: 'PROCESSED',
  }, select: { providerOrderId: true, metadata: true, processedAt: true } })
  const latest = entries.map((row) => ({ ...row, period: readPeriod(row.metadata) }))
    .filter((row): row is typeof row & { period: Period } => row.period?.subscriptionId === payment.subscription)
    .sort((a, b) => b.period.ends.localeCompare(a.period.ends) || (b.providerOrderId ?? '').localeCompare(a.providerOrderId ?? ''))[0]
  const fields = {
    provider: ASAAS_SANDBOX, planCode: 'PRO', billingInterval: 'MONTHLY',
    providerSubscriptionId: payment.subscription, providerCustomerId: payment.customer,
    providerOrderId: latest?.providerOrderId ?? null,
    status: same && current ? current.status : initialState,
    currentPeriodStart: latest ? new Date(latest.period.starts) : null,
    currentPeriodEnd: latest ? new Date(latest.period.ends) : new Date(0),
    lastPaidAt: latest?.processedAt ?? null,
  }
  if (current) {
    await tx.subscription.update({ where: { id: current.id }, data: same ? fields : { ...fields, canceledAt: initialState === 'CANCELED' ? new Date() : null } })
  } else {
    await tx.subscription.create({ data: { ...fields, userId: config.userId } })
  }
  return true
}

export async function processAsaasNotification(config: AsaasSandboxConfig, event: Notification) {
  await assertAsaasLedgerProtected()
  const key = `asaas:event:${event.id}`
  if (await prisma.paymentEvent.findUnique({ where: { eventKey: key } })) return
  let payments: AsaasPayment[] = []
  let checkoutId: string | undefined
  let status: 'ACTIVE' | 'CANCELED' | undefined
  let initialState: 'ACTIVE' | 'CANCELED' | undefined
  let subscriptionVersion: Date | undefined

  if (event.event === 'CHECKOUT_PAID' && event.checkout) {
    checkoutId = event.checkout.id
    const known = await prisma.paymentEvent.findFirst({ where: { userId: config.userId, provider: ASAAS_SANDBOX, eventType: INTENT, providerOrderId: checkoutId } })
    if (!known) {
      const unresolved = await prisma.paymentEvent.findFirst({ where: { userId: config.userId, provider: ASAAS_SANDBOX, eventType: INTENT, status: 'PROCESSING' } })
      if (unresolved) throw new Error('ASAAS_CHECKOUT_LINK_PENDING')
      return
    }
    const listed = await readAsaasCheckoutPayments(config, checkoutId)
    if (listed.hasMore) throw new Error('ASAAS_CHECKOUT_UNEXPECTED_PAGINATION')
    payments = listed.data.filter((payment) => PAID.has(payment.status) || REVERSED.has(payment.status))
    if (!payments.length) throw new Error('ASAAS_CHECKOUT_PAYMENT_PENDING')
  } else if (paymentEvents.has(event.event) && event.payment) {
    const canonical = await readAsaasPayment(config, event.payment.id)
    if (canonical.status === 'PENDING' && (event.event === 'PAYMENT_CONFIRMED' || event.event === 'PAYMENT_RECEIVED')) {
      throw new Error('ASAAS_PAYMENT_STATUS_PENDING')
    }
    payments = [canonical]
  } else if (subscriptionEvents.has(event.event) && event.subscription) {
    const existing = await prisma.subscription.findUnique({ where: { userId: config.userId } })
    if (existing?.provider !== ASAAS_SANDBOX || existing.providerSubscriptionId !== event.subscription.id) return
    subscriptionVersion = existing.updatedAt
    status = await subscriptionState(config, event.subscription.id, event.event === 'SUBSCRIPTION_DELETED')
  } else {
    return
  }

  const candidate = payments.find((payment) => payment.subscription && PAID.has(payment.status))
  if (candidate?.subscription && (checkoutId || candidate.checkoutSession)) {
    const current = await prisma.subscription.findUnique({ where: { userId: config.userId } })
    if (current?.providerSubscriptionId !== candidate.subscription) {
      initialState = await subscriptionState(config, candidate.subscription)
    }
  }

  await prisma.$transaction(async (tx) => {
    if (await tx.paymentEvent.findUnique({ where: { eventKey: key } })) return
    let linked = false
    for (const payment of payments) linked = await applyPayment(tx, config, payment, checkoutId, initialState) || linked
    if (status && event.subscription) {
      const matching = await tx.subscription.updateMany({
        where: { userId: config.userId, provider: ASAAS_SANDBOX, providerSubscriptionId: event.subscription.id, updatedAt: subscriptionVersion },
        data: { status, canceledAt: status === 'CANCELED' ? new Date() : null },
      })
      if (!matching.count) throw new Error('ASAAS_SUBSCRIPTION_CHANGED')
      linked = true
    }
    // Leave an initially unlinked payment eligible for a later retry / CHECKOUT_PAID event.
    if (!linked && payments.length) return
    await tx.paymentEvent.create({ data: {
      provider: ASAAS_SANDBOX, eventKey: key, eventType: event.event, status: 'PROCESSED', processedAt: new Date(),
      userId: linked ? config.userId : null, providerOrderId: event.payment?.id ?? checkoutId ?? event.subscription?.id,
    } })
  }, { isolationLevel: 'Serializable' })
}
