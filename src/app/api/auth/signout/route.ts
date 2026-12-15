import { NextRequest, NextResponse } from 'next/server'
import { clearAuthCookie, getTokenFromCookie, verifyToken } from '@/lib/auth'
import { hashAccountToken } from '@/lib/account-tokens'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const token = getTokenFromCookie(request.headers.get('cookie'))
  const payload = await verifyToken(token)
  if (token && payload) {
    const tokenHash = hashAccountToken(token)
    try {
      const owner = await prisma.user.findUnique({ where: { id: payload.userId }, select: { id: true } })
      if (owner) {
        await prisma.authToken.upsert({
          where: { tokenHash },
          create: { userId: owner.id, tokenHash, purpose: 'REVOKED_SESSION', expiresAt: new Date(payload.exp * 1000) },
          update: {},
        })
      }
    } catch (error) {
      console.error('Falha ao revogar sessão', error instanceof Error ? error.name : 'UnknownError')
      return NextResponse.json({ error: 'Não foi possível encerrar a sessão. Tente novamente.' }, { status: 503 })
    }
  }
  const response = NextResponse.json({ success: true })
  response.headers.set('Set-Cookie', clearAuthCookie())
  return response
}
