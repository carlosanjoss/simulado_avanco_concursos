import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser } from '@/lib/server-auth'
import { getAsaasSandboxConfig } from '@/lib/asaas-sandbox'
import { startAsaasSandboxCheckout } from '@/lib/asaas-sandbox-checkout'

export const dynamic = 'force-dynamic'

const checkoutSchema = z.object({
  provider: z.literal('ASAAS_SANDBOX').optional(),
  planCode: z.enum(['MONTHLY', 'ANNUAL', 'MENSAL']).optional(),
  billingInterval: z.enum(['MONTHLY', 'ANNUAL']).optional(),
}).refine((value) => value.planCode || value.billingInterval, 'Selecione o plano')

const headers = { 'Cache-Control': 'no-store' }
function unavailable(status = 503) {
  return NextResponse.json({ error: 'Novas assinaturas ainda não estão disponíveis.' }, { status, headers })
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request)
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401, headers })

  const parsed = checkoutSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Plano inválido' }, { status: 400, headers })
  if (parsed.data.provider !== 'ASAAS_SANDBOX') return unavailable()

  const config = getAsaasSandboxConfig()
  if (!config || config.userId !== user.id || parsed.data.billingInterval !== 'MONTHLY'
    || parsed.data.planCode === 'ANNUAL') return unavailable(404)

  try {
    const result = await startAsaasSandboxCheckout(config, user.id)
    return NextResponse.json(result.body, { status: result.status, headers })
  } catch {
    return NextResponse.json({ error: 'Não foi possível iniciar o checkout de teste. Tente novamente.' }, { status: 503, headers })
  }
}
