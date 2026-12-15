import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getAuthenticatedUser } from '@/lib/server-auth'
import { verifyPassword, clearAuthCookie } from '@/lib/auth'
import { isAccountMutationConflict, removeOwnedVectors, withAccountMutation } from '@/lib/account-mutation'

const schema = z.object({ password: z.string().min(1).max(200), confirmEmail: z.string().trim().email().max(254) })

export async function DELETE(request: NextRequest) {
  const session = await getAuthenticatedUser(request)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success || parsed.data.confirmEmail.toLowerCase() !== session.email.toLowerCase()) {
    return NextResponse.json({ error: 'Confirme exatamente o e-mail da conta' }, { status: 400 })
  }
  const account = await prisma.user.findUnique({ where: { id: session.id }, include: { subscription: true } })
  if (!account?.password || !await verifyPassword(parsed.data.password, account.password)) {
    return NextResponse.json({ error: 'Senha incorreta' }, { status: 400 })
  }
  try {
    const result = await withAccountMutation(async (tx) => {
      const current = await tx.user.findUnique({ where: { id: account.id }, include: { subscription: true } })
      if (!current || current.password !== account.password || current.accountStatus !== 'ACTIVE') return 'changed'
      if (current.subscription?.status === 'ACTIVE') return 'subscription'
      if (current.isAdmin && await tx.user.count({ where: { isAdmin: true, accountStatus: 'ACTIVE' } }) <= 1) return 'last-admin'
      await removeOwnedVectors(tx, current.id)
      await tx.user.delete({ where: { id: current.id } })
      return 'deleted'
    })
    if (result === 'changed') return NextResponse.json({ error: 'A conta foi alterada. Tente novamente.' }, { status: 409 })
    if (result === 'subscription') return NextResponse.json({ error: 'Cancele a assinatura Pro pelo suporte antes de excluir definitivamente a conta.' }, { status: 409 })
    if (result === 'last-admin') return NextResponse.json({ error: 'Transfira a administracao antes de excluir o ultimo administrador.' }, { status: 409 })
  } catch (error) {
    if (isAccountMutationConflict(error)) return NextResponse.json({ error: 'Outra alteracao ocorreu ao mesmo tempo. Tente novamente.' }, { status: 409 })
    return NextResponse.json({ error: 'Nao foi possivel remover a conta e seus materiais. Tente novamente.' }, { status: 503 })
  }
  const response = NextResponse.json({ success: true })
  response.headers.set('Set-Cookie', clearAuthCookie())
  return response
}
