import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/server-auth'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request)

    if (!user) {
      return NextResponse.json({ user: null }, { headers })
    }

    const { accountStatus: _status, tokenVersion: _version, ...publicUser } = user
    return NextResponse.json({ user: publicUser }, { headers })
  } catch (error) {
    console.error('Não foi possível consultar a sessão', { errorType: error instanceof Error ? error.name : 'unknown' })
    return NextResponse.json({ error: 'Não foi possível verificar sua sessão agora' }, { status: 503, headers })
  }
}
