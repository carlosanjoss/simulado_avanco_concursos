import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { attemptSubmissionSchema } from '@/lib/validations/attempt'

const m = vi.hoisted(() => ({ findQuiz: vi.fn(), updateQuiz: vi.fn(), findActive: vi.fn(), lastCompleted: vi.fn(), update: vi.fn(), create: vi.fn(), upsert: vi.fn(), transaction: vi.fn(), sync: vi.fn(), access: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { $transaction: m.transaction, simulado: { findFirst: m.findQuiz, update: m.updateQuiz }, tentativa: { findUnique: m.findActive, findFirst: m.lastCompleted, update: m.update, create: m.create, upsert: m.upsert } } }))
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: async () => ({ id: 'fixture-user' }) }))
vi.mock('@/lib/review-cards', () => ({ syncReviewCardsFromAttempt: m.sync }))
vi.mock('@/lib/plan-access', () => ({ getUserPlanAccess: m.access }))
import { GET as getAttempt, POST as saveAttempt } from '@/app/api/tentativa/route'
import { POST as answer } from '@/app/api/resposta/route'

const question = (id: number) => ({ id, tipo: 'multipla_escolha', opcoes: ['A) Sim', 'B) Não'], resposta_correta: 'A', justificativa: 'Resposta de referência' })
const quiz = { id: 'fixture-quiz', questoesJson: JSON.stringify([question(17), question(3)]), scoringMode: 'STANDARD', examMode: false, feedbackMode: 'IMMEDIATE' }
const done = { id: 'fixture-attempt', respostas: '{"3":"B) Não","17":"A) Sim"}', pontuacao: 1, percentual: 50, durationSeconds: 45, concluidoEm: new Date() }
const txn = { simulado: { update: m.updateQuiz }, tentativa: { findUnique: m.findActive, findFirst: m.lastCompleted, update: m.update, create: m.create, upsert: m.upsert } }
function req(path: string, body?: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/' + path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined)
}
beforeEach(() => {
  vi.resetAllMocks()
  m.findQuiz.mockResolvedValue(quiz)
  m.findActive.mockResolvedValue(null)
  m.lastCompleted.mockResolvedValue(null)
  m.transaction.mockImplementation((op) => op(txn))
  m.upsert.mockResolvedValue({ id: 'fixture-attempt' })
  m.access.mockResolvedValue({ reviewNotebook: true })
})

describe('tentativas: estado, ordem e dependências', () => {
  it('usa a ordem das perguntas, não o valor numérico dos IDs', async () => {
    expect((await answer(req('resposta', { simuladoId: 'fixture-quiz', questionId: 3, answer: 'A) Sim' }))).status).toBe(409)
    expect(m.upsert).not.toHaveBeenCalled()
    const first = await answer(req('resposta', { simuladoId: 'fixture-quiz', questionId: 17, answer: 'A) Sim' }))
    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ tentativaId: 'fixture-attempt' })
    expect(m.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ currentIndex: 0 }) }))
  })
  it('devolve o mesmo resultado para uma tentativa já confirmada, sem nova linha ou revisão', async () => {
    m.lastCompleted.mockResolvedValue(done)
    const response = await saveAttempt(req('tentativa', { simuladoId: 'fixture-quiz', attemptId: done.id, isFinal: true }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ tentativaId: done.id, pontuacao: 1, percentual: 50 })
    expect(m.create).not.toHaveBeenCalled()
    expect(m.sync).not.toHaveBeenCalled()
  })
  it('não conta entradas que não pertencem ao simulado para completar a prova', async () => {
    const response = await saveAttempt(req('tentativa', { simuladoId: 'fixture-quiz', isFinal: true, respostas: { 17: 'A) Sim', 22: 'A) Sim' } }))
    expect(response.status).toBe(409)
    expect(m.create).not.toHaveBeenCalled()
  })
  it('repete conflito serializável limitado, sem converter erro secundário em falha do resultado', async () => {
    m.transaction.mockRejectedValueOnce({ code: 'P2034' })
    m.findActive.mockResolvedValue({ id: done.id, respostas: done.respostas })
    m.update.mockResolvedValue(done)
    m.access.mockRejectedValue(new Error('Serviço de revisão temporariamente indisponível'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await saveAttempt(req('tentativa', { simuladoId: 'fixture-quiz', isFinal: true, attemptId: done.id }))
      expect(response.status).toBe(200)
      expect((await response.json()).evaluations['17'].correct).toBe(true)
      expect(m.transaction).toHaveBeenCalledTimes(2)
    } finally { log.mockRestore() }
  })
  it('em prova com feedback adiado, informa progresso sem gabarito até finalizar', async () => {
    m.findQuiz.mockResolvedValue({ ...quiz, feedbackMode: 'DEFERRED', examMode: true })
    m.findActive.mockResolvedValue({ ...done, concluidoEm: null, markedQuestions: '[]' })
    const progress = await getAttempt(req('tentativa?simuladoId=fixture-quiz'))
    expect(progress.status).toBe(200)
    expect((await progress.json()).progress).toMatchObject({ evaluations: {}, completed: false })
  })
  it('não reabre tentativa concluída quando chega um salvamento pendente da mesma sessão', async () => {
    const response = await saveAttempt(req('tentativa', { simuladoId: 'fixture-quiz', attemptId: done.id, respostas: { 17: 'A) Sim' } }))
    expect(response.status).toBe(409)
    expect(m.upsert).not.toHaveBeenCalled()
  })
  it('aceita rascunho apagado sem tratar texto vazio como resposta confirmada', () => {
    expect(attemptSubmissionSchema.safeParse({ simuladoId: 'fixture-quiz', selectedAnswers: { 17: '' } }).success).toBe(true)
    expect(attemptSubmissionSchema.safeParse({ simuladoId: 'fixture-quiz', respostas: { 17: '' } }).success).toBe(false)
  })
})
