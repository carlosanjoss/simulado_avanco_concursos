import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SubscriptionPage from '@/app/dashboard/assinatura/page'

const mock = vi.hoisted(() => ({ auth: vi.fn(), subscription: vi.fn(), config: vi.fn() }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/components/dashboard/DashboardShell', () => ({ default: ({ children }: { children: React.ReactNode }) => children }))
vi.mock('@/components/billing/CheckoutButton', () => ({
  CheckoutButton: ({ children }: { children: React.ReactNode }) =>
    React.createElement('button', null, children),
}))
vi.mock('@/components/billing/PaymentStatusBanner', () => ({ PaymentStatusBanner: () => null }))
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUserFromCookie: mock.auth }))
vi.mock('@/lib/prisma', () => ({ prisma: { subscription: { findUnique: mock.subscription } } }))
vi.mock('@/lib/usage-limit', () => ({ getMonthlyUsage: async () => ({ unlimited: false, used: 0, limit: 2 }) }))
vi.mock('@/lib/asaas-sandbox', () => ({ getAsaasSandboxConfig: mock.config }))

beforeEach(() => {
  vi.stubGlobal('React', React)
  mock.auth.mockResolvedValue({ id: 'synthetic_student', email: 'owner@example.test' })
  mock.config.mockReturnValue({ userId: 'synthetic_student', priceCents: 2490 })
  mock.subscription.mockResolvedValue(null)
  vi.stubEnv('NEXT_PUBLIC_NUVEMSHOP_PRO_MONTHLY_URL', 'https://legacy.example.test')
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('dashboard subscription entry', () => {
  it('shows the separate test option only to the configured synthetic user, without a legacy or public fallback', async () => {
    const markup = renderToStaticMarkup(await SubscriptionPage({}))
    expect(markup).toContain('Testar checkout Asaas')
    expect(markup).toContain('24,90')
    expect(markup).not.toMatch(/Escolher mensal|Nuvemshop|legacy\.example\.test|Novas assinaturas em breve/i)
    mock.auth.mockResolvedValue({ id: 'other_user', email: 'other@example.test' })
    const other = renderToStaticMarkup(await SubscriptionPage({}))
    expect(other).not.toContain('Testar checkout Asaas')
    expect(other).toContain('Novas assinaturas em breve')
    expect(other).not.toMatch(/Escolher mensal|Nuvemshop|legacy\.example\.test/i)
  })

  it('does not offer the test checkout to a synthetic user with a previous Nuvemshop subscription', async () => {
    mock.subscription.mockResolvedValue({ provider: 'NUVEMSHOP', status: 'CANCELED', currentPeriodEnd: new Date(0) })
    expect(renderToStaticMarkup(await SubscriptionPage({}))).not.toContain('Testar checkout Asaas')
  })
})

it('shows complimentary Pro privileges without claiming an active paid subscription', async () => {
  mock.auth.mockResolvedValue({ id: 'staff', email: 'staff@example.test', isAdmin: true })
  const markup = renderToStaticMarkup(await SubscriptionPage({}))
  expect(markup).toContain('Assinatura atual: Grátis')
  expect(markup).toContain('Benefícios Pro concedidos à sua conta, sem assinatura paga.')
  expect(markup).toContain('0 de 2')
})