import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withAttemptTransaction } from '@/lib/attempt-transaction'
import { evaluateAnswer } from '@/lib/quiz-evaluation'
import type { Question } from '@/types/quiz'
import { answerSubmissionSchema } from '@/lib/validations/attempt'
import { getAuthenticatedUser } from '@/lib/server-auth'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  // Skip auth during build time
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return NextResponse.json({ evaluation: { correct: true, explanation: 'build-time' } })
  }

  const user = await getAuthenticatedUser(request)
  if (!user) {
    return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
  }

  const parsed = answerSubmissionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Resposta inválida' }, { status: 400 })
  }
  const body = parsed.data

  const simulado = await prisma.simulado.findFirst({
    where: { id: body.simuladoId, userId: user.id, deletedAt: null },
    select: { questoesJson: true, feedbackMode: true, examMode: true },
  })
  if (!simulado) return NextResponse.json({ error: 'Simulado não encontrado' }, { status: 404 })

  if (simulado.feedbackMode === 'DEFERRED') return NextResponse.json({ error: 'A correção estará disponível ao finalizar a prova.' }, { status: 409 })
  let questions: Question[]
  try {
    questions = JSON.parse(simulado.questoesJson)
    if (!Array.isArray(questions) || questions.some((item) => !item || !Array.isArray(item.opcoes))) throw new Error()
  } catch { return NextResponse.json({ error: 'Não foi possível ler as questões do simulado.' }, { status: 409 }) }
  const questionIndex = questions.findIndex((item) => item.id === body.questionId)
  const question = questions[questionIndex]
  if (!question) return NextResponse.json({ error: 'Questão não encontrada' }, { status: 404 })

  const answer = question.tipo === 'discursiva' ? body.answer : question.opcoes.find((option) => option.trim() === body.answer)
  if (!answer) return NextResponse.json({ error: 'Resposta inválida para esta questão.' }, { status: 400 })

  const activeKey = `${user.id}:${body.simuladoId}`
  try {
    return await withAttemptTransaction(async (tx) => {
      const existing = await tx.tentativa.findUnique({ where: { activeKey } })
      let answers: Record<string, string>
      try {
        answers = existing ? JSON.parse(existing.respostas) : {}
        if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new Error()
      } catch { return NextResponse.json({ error: 'Não foi possível recuperar as respostas já salvas.' }, { status: 409 }) }
      const firstUnanswered = questions.findIndex((item) => answers[item.id] === undefined)
      if (!simulado.examMode && firstUnanswered !== -1 && questionIndex > firstUnanswered) {
        return NextResponse.json({ error: 'Responda as questões anteriores primeiro.' }, { status: 409 })
      }
      if (answers[body.questionId] !== undefined && answers[body.questionId] !== answer) {
        return NextResponse.json({ error: 'Esta resposta já foi confirmada.' }, { status: 409 })
      }
      answers[body.questionId] = answer
      const attempt = await tx.tentativa.upsert({
        where: { activeKey },
        create: {
          activeKey,
          simuladoId: body.simuladoId,
          userId: user.id,
          respostas: JSON.stringify(answers),
          selectedAnswers: JSON.stringify(answers),
          pontuacao: 0,
          totalQuestoes: questions.length,
          percentual: 0,
          currentIndex: questionIndex,
        },
        update: {
          respostas: JSON.stringify(answers),
          selectedAnswers: JSON.stringify(answers),
          currentIndex: questionIndex,
        },
      })
      await tx.simulado.update({ where: { id: body.simuladoId }, data: { status: 'EM_ANDAMENTO' } })
      return NextResponse.json({ evaluation: evaluateAnswer(question, answer), tentativaId: attempt.id })
    })
  } catch {
    return NextResponse.json({ error: 'Não foi possível salvar a resposta. Tente novamente.' }, { status: 503 })
  }
}
