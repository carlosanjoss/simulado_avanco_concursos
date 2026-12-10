import { NextRequest, NextResponse } from 'next/server'
import { authenticAsaasWebhook, getAsaasSandboxConfig } from '@/lib/asaas-sandbox'
import { asaasNotification, processAsaasNotification } from '@/lib/asaas-sandbox-webhook'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const config = getAsaasSandboxConfig()
  if (!config) return new NextResponse(null, { status: 404 })
  if (!authenticAsaasWebhook(config, request.headers.get('asaas-access-token'))) {
    return new NextResponse(null, { status: 401 })
  }
  const raw = await request.text().catch(() => null)
  if (!raw || raw.length > 65_536) return new NextResponse(null, { status: 400 })
  const event = asaasNotification.safeParse((() => { try { return JSON.parse(raw) } catch { return null } })())
  if (!event.success) return new NextResponse(null, { status: 400 })
  try {
    await processAsaasNotification(config, event.data)
    return NextResponse.json({ received: true })
  } catch {
    // Don't log provider payloads, headers or credentials. Asaas can retry safely.
    return new NextResponse(null, { status: 503, headers: { 'Retry-After': '30' } })
  }
}
