import 'server-only'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { isSubscriptionActive } from '@/lib/plans'
import { ASAAS_SANDBOX, AsaasApiError, asaasCheckoutUrl, CHECKOUT_MINUTES, createAsaasCheckout, type AsaasSandboxConfig } from '@/lib/asaas-sandbox'

import { assertAsaasLedgerProtected } from '@/lib/asaas-sandbox-ledger'

export const INTENT = 'asaas:checkout-intent'

export async function startAsaasSandboxCheckout(config: AsaasSandboxConfig, userId: string) {
  if (userId !== config.userId) return { status: 404, body: { error: 'Checkout indisponível.' } }
  await assertAsaasLedgerProtected()
  const cutoff = new Date(Date.now() - (CHECKOUT_MINUTES * 60 + 60) * 1000)
  const reserved = await prisma.$transaction(async (tx) => {
    const subscription = await tx.subscription.findUnique({ where: { userId } })
    // Leave all legacy records untouched, even when their access expired.
    if (subscription && (subscription.provider !== ASAAS_SANDBOX || isSubscriptionActive(subscription)
      || (subscription.providerSubscriptionId && subscription.status !== 'CANCELED'))) return { blocked: true as const }
    const existing = await tx.paymentEvent.findFirst({
      where: { userId, provider: ASAAS_SANDBOX, eventType: INTENT, status: { in: ['RECEIVED', 'PROCESSING', 'PROCESSED'] }, createdAt: { gte: cutoff } },
      orderBy: { createdAt: 'desc' },
    })
    if (existing) return { intent: existing, created: false as const }
    const intent = await tx.paymentEvent.create({ data: {
      userId, eventType: INTENT, provider: ASAAS_SANDBOX, eventKey: `asaas:intent:${randomUUID()}`,
      status: 'PROCESSING', metadata: JSON.stringify({ priceCents: config.priceCents }),
    } })
    return { intent, created: true as const }
  }, { isolationLevel: 'Serializable' })
  if ('blocked' in reserved) return { status: 409, body: { error: 'Há uma assinatura ou recorrência existente nesta conta.' } }
  const { intent } = reserved
  let checkoutId = intent.providerOrderId
  if (reserved.created) {
    try {
      checkoutId = await createAsaasCheckout(config, intent.eventKey)
      await prisma.paymentEvent.update({ where: { id: intent.id }, data: { providerOrderId: checkoutId, status: 'PROCESSED', processedAt: new Date() } })
    } catch (error) {
      // When the provider might have accepted the POST, don't create another live session.
      if (error instanceof AsaasApiError && [400, 401, 403, 422].includes(error.status)) {
        await prisma.paymentEvent.updateMany({ where: { id: intent.id, status: 'PROCESSING' }, data: { status: 'FAILED', errorMessage: 'ASAAS_CHECKOUT_REJECTED' } })
      }
      return { status: 503, body: { error: 'Não foi possível confirmar a sessão de teste. Tente novamente mais tarde.' } }
    }
  }
  if (!checkoutId || (Date.now() - intent.createdAt.getTime()) >= CHECKOUT_MINUTES * 60 * 1000) {
    return { status: 503, body: { error: 'Já existe uma sessão de teste em criação ou expirando. Tente novamente mais tarde.' } }
  }
  return { status: reserved.created ? 201 : 200, body: {
    checkoutUrl: asaasCheckoutUrl(checkoutId), interval: 'MONTHLY', idempotencyKey: intent.eventKey,
    duplicate: !reserved.created, statusUrl: '/api/billing/status', pendingUrl: '/dashboard/assinatura?sandbox=asaas&payment=pending',
  } }
}
