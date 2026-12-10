import { NextRequest, NextResponse } from 'next/server'
import { withAttemptTransaction } from '@/lib/attempt-transaction'
import { prisma } from '@/lib/prisma'
import { evaluateAnswer } from '@/lib/quiz-evaluation'
import { attemptSubmissionSchema } from '@/lib/validations/attempt'
import type { Question } from '@/types/quiz'
import { getAuthenticatedUser } from '@/lib/server-auth'
import { syncReviewCardsFromAttempt } from '@/lib/review-cards'
import { getUserPlanAccess } from '@/lib/plan-access'

export const dynamic = 'force-dynamic'

function parseAnswers(value: string | null): Record<string, string> {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : {}
  } catch {
    return {}
  }
}

export async function POST(request: NextRequest) {
  try {
    // Skip auth during build time
    if (process.env.NEXT_PHASE === 'phase-production-build') {
      return NextResponse.json({ success: true, tentativaId: 'build', isFinal: false })
    }

    const user = await getAuthenticatedUser(request)
    if (!user) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    }

    const parsed = attemptSubmissionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Dados da tentativa inválidos' }, { status: 400 })
    const body = parsed.data

    const simulado = await prisma.simulado.findFirst({
      where: { id: body.simuladoId, userId: user.id, deletedAt: null },
      select: { id: true, questoesJson: true, scoringMode: true, examMode: true, feedbackMode: true },
    })
    if (!simulado) return NextResponse.json({ error: 'Simulado não encontrado' }, { status: 404 })
    const questions = JSON.parse(simulado.questoesJson) as Question[]

    const activeKey = `${user.id}:${simulado.id}`
    if (!Array.isArray(questions) || !questions.length) return NextResponse.json({ error: 'O simulado não tem questões disponíveis.' }, { status: 409 })
    const ids = new Set(questions.map(({ id }) => String(id)))
    const mergeAnswers = (existing: { respostas: string; selectedAnswers: string | null } | null) => {
      const respostas = Object.fromEntries(Object.entries({ ...parseAnswers(existing?.respostas ?? null), ...body.respostas }).filter(([id, answer]) => ids.has(id) && answer.trim() && answer !== '__BLANK__'))
      if (simulado.feedbackMode === 'DEFERRED') {
        for (const question of questions) if (question.tipo === 'discursiva' && body.selectedAnswers[String(question.id)]?.trim() === '') delete respostas[String(question.id)]
      }
      const selectedAnswers = Object.fromEntries(Object.entries({ ...parseAnswers(existing?.selectedAnswers ?? null), ...body.selectedAnswers, ...respostas }).filter(([id]) => ids.has(id)))
      return { respostas, selectedAnswers }
    }

    if (body.isFinal) {
      const result = await withAttemptTransaction(async (tx) => {
        const existing = await tx.tentativa.findUnique({ where: { activeKey } })
        if (body.attemptId && existing?.id !== body.attemptId) {
          const completed = await tx.tentativa.findFirst({ where: { id: body.attemptId, simuladoId: simulado.id, userId: user.id, concluidoEm: { not: null } } })
          return completed ? { tentativa: completed, fresh: false as const } : null
        }
        const { respostas, selectedAnswers } = mergeAnswers(existing)
        if (Object.keys(respostas).length !== questions.length && !simulado.examMode) {
          return null
        }
        if (simulado.examMode) questions.forEach((question) => { if (!respostas[question.id]) respostas[question.id] = '__BLANK__' })
        const objectiveQuestions = questions.filter((question) => question.tipo !== 'discursiva')
        const correctCount = objectiveQuestions.filter(
          (question) => evaluateAnswer(question, respostas[question.id]).correct,
        ).length
        const incorrectCount = objectiveQuestions.filter((question) => respostas[question.id] !== '__BLANK__' && !evaluateAnswer(question, respostas[question.id]).correct).length
        const pontuacao = simulado.scoringMode === 'NEGATIVE_ONE' ? correctCount - incorrectCount : correctCount
        const percentual = objectiveQuestions.length ? (pontuacao / objectiveQuestions.length) * 100 : 0
        const now = new Date()
        const durationSeconds = Math.max(1, body.elapsedSeconds ?? existing?.durationSeconds ?? 0)

        const tentativa = existing
          ? await tx.tentativa.update({
              where: { id: existing.id },
              data: {
                activeKey: null,
                respostas: JSON.stringify(respostas),
                selectedAnswers: JSON.stringify(selectedAnswers),
                pontuacao,
                totalQuestoes: questions.length,
                percentual,
                currentIndex: questions.length - 1,
                concluidoEm: now,
                durationSeconds,
                markedQuestions: JSON.stringify(body.markedQuestions),
              },
            })
          : await tx.tentativa.create({
              data: {
                simuladoId: simulado.id,
                userId: user.id,
                respostas: JSON.stringify(respostas),
                selectedAnswers: JSON.stringify(selectedAnswers),
                pontuacao,
                totalQuestoes: questions.length,
                percentual,
                currentIndex: questions.length - 1,
                concluidoEm: now,
                durationSeconds,
                markedQuestions: JSON.stringify(body.markedQuestions),
              },
            })

        await tx.simulado.update({ where: { id: simulado.id }, data: { status: 'CONCLUIDO' } })
        return { tentativa, fresh: true as const }
      })
      if (!result) return NextResponse.json({ error: 'Confira a tentativa ativa e responda todas as questões antes de finalizar.' }, { status: 409 })
      const { tentativa, fresh } = result
      const respostas = parseAnswers(tentativa.respostas)
      const evaluations = Object.fromEntries(questions.filter((question) => respostas[question.id] !== undefined).map((question) => [question.id, evaluateAnswer(question, respostas[question.id])]))
      if (fresh) {
        try {
          if ((await getUserPlanAccess(user)).reviewNotebook) await syncReviewCardsFromAttempt({ userId: user.id, simuladoId: simulado.id, questions, answers: respostas })
        } catch { console.error('Falha ao sincronizar o caderno de erros após a finalização') }
      }
      return NextResponse.json({ success: true, tentativaId: tentativa.id, pontuacao: tentativa.pontuacao, percentual: tentativa.percentual, durationSeconds: tentativa.durationSeconds, evaluations, isFinal: true })
    }

    const tentativa = await withAttemptTransaction(async (tx) => {
      const existing = await tx.tentativa.findUnique({ where: { activeKey } })
      if (body.attemptId && existing?.id !== body.attemptId) return null
      const { respostas, selectedAnswers } = mergeAnswers(existing)
      const tentativa = await tx.tentativa.upsert({
        where: { activeKey },
        create: {
          activeKey,
          simuladoId: simulado.id,
          userId: user.id,
          respostas: JSON.stringify(respostas),
          selectedAnswers: JSON.stringify(selectedAnswers),
          pontuacao: 0,
          totalQuestoes: questions.length,
          percentual: 0,
          currentIndex: body.currentIndex ?? 0,
          durationSeconds: body.elapsedSeconds ?? 0,
          markedQuestions: JSON.stringify(body.markedQuestions),
        },
        update: {
          respostas: JSON.stringify(respostas),
          selectedAnswers: JSON.stringify(selectedAnswers),
          currentIndex: body.currentIndex ?? existing?.currentIndex ?? 0,
          durationSeconds: body.elapsedSeconds ?? existing?.durationSeconds ?? 0,
          markedQuestions: JSON.stringify(body.markedQuestions),
        },
      })
      await tx.simulado.update({ where: { id: simulado.id }, data: { status: 'EM_ANDAMENTO' } })
      return tentativa
    })
    if (!tentativa) return NextResponse.json({ error: 'Esta tentativa não está mais ativa.' }, { status: 409 })
    return NextResponse.json({ success: true, tentativaId: tentativa.id, isFinal: false })
  } catch (error) {
    console.error('Error saving attempt:', error)
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    // Skip auth during build time
    if (process.env.NEXT_PHASE === 'phase-production-build') {
      return NextResponse.json({ progress: null })
    }

    const user = await getAuthenticatedUser(request)
    if (!user) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    }

    const simuladoId = new URL(request.url).searchParams.get('simuladoId')
    if (!simuladoId) return NextResponse.json({ error: 'simuladoId obrigatório' }, { status: 400 })

    const simulado = await prisma.simulado.findFirst({
      where: { id: simuladoId, userId: user.id, deletedAt: null },
      select: { questoesJson: true, feedbackMode: true },
    })
    if (!simulado) return NextResponse.json({ error: 'Simulado não encontrado' }, { status: 404 })

    const activeKey = `${user.id}:${simuladoId}`
    const tentativa = await prisma.tentativa.findUnique({ where: { activeKey } })
      ?? await prisma.tentativa.findFirst({
        where: { simuladoId, userId: user.id, concluidoEm: { not: null } },
        orderBy: { concluidoEm: 'desc' },
      })
    if (!tentativa) return NextResponse.json({ progress: null })

    const answers = parseAnswers(tentativa.respostas)
    const evaluations = !tentativa.concluidoEm && simulado.feedbackMode === 'DEFERRED' ? {} : Object.fromEntries(
      (JSON.parse(simulado.questoesJson) as Question[])
        .filter((question) => answers[question.id] !== undefined)
        .map((question) => [question.id, evaluateAnswer(question, answers[question.id])]),
    )

    const storedElapsedSeconds = tentativa.durationSeconds ?? 0
    const elapsedSeconds = !tentativa.concluidoEm && storedElapsedSeconds > 12 * 60 * 60
      ? 0
      : storedElapsedSeconds

    return NextResponse.json({
      progress: {
        currentIndex: tentativa.currentIndex,
        tentativaId: tentativa.id,
        selectedAnswers: parseAnswers(tentativa.selectedAnswers),
        respostas: answers,
        evaluations,
        completed: Boolean(tentativa.concluidoEm),
        elapsedSeconds,
        markedQuestions: (() => { try { return JSON.parse(tentativa.markedQuestions || '[]') } catch { return [] } })(),
        result: tentativa.concluidoEm ? {
          score: tentativa.pontuacao,
          percentage: tentativa.percentual,
          durationSeconds: tentativa.durationSeconds,
          completedAt: tentativa.concluidoEm.toISOString(),
        } : null,
      },
    })
  } catch (error) {
    console.error('Error fetching progress:', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
