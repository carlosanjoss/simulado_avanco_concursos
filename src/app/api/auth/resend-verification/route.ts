import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { checkAuthRateLimit, getRequestIp } from '@/lib/auth-rate-limit'
import { createAccountToken } from '@/lib/account-tokens'
import { isEmailConfigured, sendVerificationEmail } from '@/lib/email'

const schema = z.object({ email: z.string().trim().email().max(254) })
const genericResponse = { success: true, message: 'Se a conta precisar de confirmação, enviaremos um novo e-mail.' }

export async function POST(request: NextRequest) {
  if (!isEmailConfigured()) return NextResponse.json({ error: 'Reenvio indisponível no momento.' }, { status: 503 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json(genericResponse)
  const email = parsed.data.email.toLowerCase()
  const ip = getRequestIp(request)
  if (!await checkAuthRateLimit(`verify-ip:${ip}`) || !await checkAuthRateLimit(`verify:${ip}:${email}`)) return NextResponse.json(genericResponse)
  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, emailVerifiedAt: true, accountStatus: true } })
    if (!user || user.emailVerifiedAt || user.accountStatus !== 'ACTIVE') return NextResponse.json(genericResponse)
    const token = await createAccountToken(user.id, 'VERIFY_EMAIL', 24 * 60 * 60 * 1000)
    const delivery = await sendVerificationEmail({ to: user.email, token })
    if (!delivery.sent) console.error('Verification resend failed', { transport: delivery.transport })
  } catch {
    console.error('Verification resend could not be processed')
  }
  return NextResponse.json(genericResponse)
}
