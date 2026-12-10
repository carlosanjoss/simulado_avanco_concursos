import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAdminUser } from '@/lib/server-auth'
import { buildInviteUrl, isEmailConfigured, sendInviteEmail } from '@/lib/email'
import crypto from 'node:crypto'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const inviteSchema = z.object({
  email: z.string().trim().email().max(254),
  name: z.string().trim().max(100).optional(),
  resend: z.boolean().optional(),
  preview: z.boolean().optional(),
}).strict()

export async function POST(request: NextRequest) {
  try {
    const adminUser = await getAdminUser(request)
    if (!adminUser) {
      return NextResponse.json({ error: 'Acesso negado: apenas administradores' }, { status: 403 })
    }

    const parsed = inviteSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Dados do convite inválidos' }, { status: 400 })
    const { email, name, resend, preview } = parsed.data
    const normalizedEmail = email.toLowerCase()
    const recipientName = name || undefined

    // Verificar se usuário já existe
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, password: true },
    })

    if (existingUser && existingUser.password) {
      return NextResponse.json({ error: 'Este e-mail já está cadastrado' }, { status: 400 })
    }

    // Verificar se já existe convite pendente
    const existingInvite = await prisma.pendingInvite.findUnique({
      where: { email: normalizedEmail },
    })

    if (existingInvite && !existingInvite.used && existingInvite.expiresAt > new Date()) {
      if (!resend && !preview) {
        return NextResponse.json({
          error: 'Já existe um convite pendente para este e-mail',
          inviteId: existingInvite.id,
          expiresAt: existingInvite.expiresAt
        }, { status: 400 })
      }
      // Reenviar: atualiza token e expiração
    }

    // Gerar token único
    const inviteToken = crypto.randomBytes(32).toString('hex')
    const inviteTokenHash = crypto.createHash('sha256').update(inviteToken).digest('hex')
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 dias

    // URL do convite
    const inviteUrl = buildInviteUrl(inviteToken)

    // Se for preview, não salva no banco e não envia e-mail
    if (preview) {
      return NextResponse.json({
        success: true,
        preview: true,
        inviteUrl,
      })
    }

    // Criar ou atualizar convite
    await prisma.pendingInvite.upsert({
      where: { email: normalizedEmail },
      create: {
        email: normalizedEmail,
        token: inviteTokenHash,
        name: recipientName,
        expiresAt,
      },
      update: {
        token: inviteTokenHash,
        name: recipientName,
        expiresAt,
        used: false,
      },
    })

    await prisma.adminAuditLog.create({
      data: {
        actorUserId: adminUser.id,
        targetUserId: existingUser?.id,
        action: resend ? 'USER_INVITE_RESENT' : 'USER_INVITED',
        metadata: JSON.stringify({ email: normalizedEmail }),
      },
    })

    // Enviar e-mail de convite (se configurado)
    const emailResult = await sendInviteEmail({
      to: normalizedEmail,
      inviteUrl,
      name: recipientName,
    })

    return NextResponse.json({
      success: true,
      emailSent: emailResult.sent,
      emailError: emailResult.error,
      emailTransport: emailResult.transport,
      emailConfigured: isEmailConfigured(),
      message: emailResult.sent
        ? (resend ? 'Convite reenviado por e-mail' : 'Convite enviado por e-mail')
        : isEmailConfigured()
          ? 'Convite criado, mas o e-mail não pôde ser enviado. Copie o link manualmente.'
          : 'Convite criado. E-mail não configurado — copie o link manualmente.',
      inviteUrl,
    })
  } catch (error) {
    console.error('Erro ao criar convite:', error)
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}
