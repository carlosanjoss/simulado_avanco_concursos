import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hashPassword, createToken, setAuthCookie } from '@/lib/auth'
import { checkAuthRateLimit, getRequestIp } from '@/lib/auth-rate-limit'
import { createHash } from 'node:crypto'
import { LEGAL_VERSION } from '@/lib/legal-version'
import { Prisma } from '@prisma/client'
import { createAccountToken } from '@/lib/account-tokens'
import { isEmailConfigured, sendVerificationEmail } from '@/lib/email'

export const dynamic = 'force-dynamic'
const signupPending = { verificationRequired: true }

class SignupError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json().catch(() => null)
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }
    const { email, password, name, token, bootstrapToken, termsAccepted } = payload
    if ((token != null && typeof token !== 'string') || (bootstrapToken != null && typeof bootstrapToken !== 'string')) {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    if (typeof email !== 'string' || !email || typeof password !== 'string' || !password) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    if (termsAccepted !== true) {
      return NextResponse.json({ error: 'Você precisa aceitar os Termos de Uso e a Política de Privacidade' }, { status: 400 })
    }
    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return NextResponse.json({ error: 'A senha deve ter no mínimo 8 caracteres e no máximo 72 bytes' }, { status: 400 })
    }

    const normalizedEmail = email.trim().toLowerCase()
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
    }
    const ip = getRequestIp(request)
    if (!await checkAuthRateLimit(`${ip}:${normalizedEmail}`) || !await checkAuthRateLimit(`signup-ip:${ip}`)) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde 15 minutos.' }, { status: 429 })
    }
    const cleanName = (typeof name === 'string' && name.trim() ? name.trim() : normalizedEmail.split('@')[0]).slice(0, 100)
    const configuredBootstrapToken = process.env.ADMIN_BOOTSTRAP_TOKEN
    const canBootstrap = Boolean(configuredBootstrapToken && bootstrapToken === configuredBootstrapToken)
    const tokenHash = token ? createHash('sha256').update(token).digest('hex') : null
    const passwordHash = await hashPassword(password)

    const user = await prisma.$transaction(async (tx) => {
      const invite = tokenHash ? await tx.pendingInvite.findUnique({ where: { token: tokenHash } }) : null
      if (tokenHash && (!invite || invite.used || invite.expiresAt < new Date())) {
        throw new SignupError('Convite inválido ou expirado')
      }
      if (invite && invite.email !== normalizedEmail) throw new SignupError('E-mail não confere com o convite')

      const existingUser = await tx.user.findUnique({ where: { email: normalizedEmail } })
      if (existingUser?.password || (existingUser && !invite)) return null

      let createdUser
      if (existingUser) {
        createdUser = await tx.user.update({
          where: { id: existingUser.id },
          data: { name: cleanName, password: passwordHash, accountStatus: 'ACTIVE', emailVerifiedAt: new Date(), termsAcceptedAt: new Date(), legalVersion: LEGAL_VERSION, tokenVersion: { increment: 1 } },
        })
      } else {
        const userCount = await tx.user.count()
        const isAdmin = userCount === 0 && canBootstrap
        createdUser = await tx.user.create({
          data: { email: normalizedEmail, name: cleanName, password: passwordHash, isAdmin, emailVerifiedAt: invite || isAdmin ? new Date() : null, termsAcceptedAt: new Date(), legalVersion: LEGAL_VERSION },
        })
      }

      if (invite) {
        const consumed = await tx.pendingInvite.updateMany({
          where: { id: invite.id, used: false, expiresAt: { gt: new Date() } }, data: { used: true },
        })
        if (consumed.count !== 1) throw new SignupError('Convite já utilizado ou expirado')
      }
      return createdUser
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (!user) return NextResponse.json(signupPending)
    if (!user.emailVerifiedAt) {
      if (!isEmailConfigured()) return NextResponse.json(signupPending)
      try {
        const verificationToken = await createAccountToken(user.id, 'VERIFY_EMAIL', 24 * 60 * 60 * 1000)
        const delivery = await sendVerificationEmail({ to: user.email, token: verificationToken })
        if (!delivery.sent) console.error('Signup verification email was not delivered')
        return NextResponse.json(signupPending)
      } catch {
        console.error('Signup verification email could not be processed')
        return NextResponse.json(signupPending)
      }
    }

    const authToken = await createToken({
      userId: user.id,
      email: user.email,
      isAdmin: user.isAdmin,
      tokenVersion: user.tokenVersion,
    })

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        imageUrl: user.imageUrl,
        isAdmin: user.isAdmin,
      },
    })
    response.headers.set('Set-Cookie', setAuthCookie(authToken))
    return response
  } catch (error) {
    if (error instanceof SignupError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return NextResponse.json(signupPending)
    console.error('Erro no cadastro:', error)
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}
