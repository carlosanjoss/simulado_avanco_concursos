import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({ examFind: vi.fn(), quizFind: vi.fn(), attemptsFind: vi.fn(), tx: vi.fn(), task: vi.fn(), settings: vi.fn(), db: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { examNotice: { findMany: m.examFind }, simulado: { findMany: m.quizFind }, tentativa: { findMany: m.attemptsFind }, $transaction: m.tx, $queryRaw: m.db, studyPlanProgress: { upsert: m.task }, studyPlanSettings: { upsert: m.settings } } }))
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: async () => ({ id: 'fixture-user' }) }))
vi.mock('@/lib/plan-access', () => ({ getUserPlanAccess: async () => ({ studyPlan: true, examNotice: true }) }))
vi.mock('@/lib/ai-providers', () => ({ getProviderConfiguration: () => [] }))
vi.mock('@/lib/email', () => ({ isEmailConfigured: () => false }))
vi.mock('@/lib/nuvemshop', () => ({ isNuvemshopConfigured: () => false }))
import { GET as notices, POST as createNotice } from '@/app/api/exam-notices/route'
import { POST as sync, PUT as plan } from '@/app/api/study-plan/route'
import { GET as health } from '@/app/api/health/route'
import { calendarDateSchema } from '@/lib/validations/calendar-date'

function req(route: string, method = 'GET', body?: object) {
  return new NextRequest('http://localhost/api/' + route, { method, ...(body ? { body: JSON.stringify(body) } : {}) })
}
beforeEach(() => vi.clearAllMocks())
const task = { id: 'exemplo', scheduledDate: '2028-02-29', theme: 'Revisão', mode: 'Questões', duration: 20 }
describe('integridade dos dados de estudo', () => {
  it.each(['2027-02-29', '2027-02-30', '2027-05-00', '2027-11-31', '2027-99-01', '0000-01-01'])('rejeita calendário impossível %s', (date) => {
    expect(calendarDateSchema.safeParse(date).success).toBe(false)
  })
  it('aceita o dia bissexto real', () => expect(calendarDateSchema.safeParse('2028-02-29').success).toBe(true))
  it('não grava planos com datas normalizáveis para outro mês ou IDs duplicados', async () => {
    expect((await sync(req('study-plan', 'POST', { action: 'sync', weekKey: '2027-02-22', tasks: [{ ...task, scheduledDate: '2027-02-30' }] })))?.status).toBe(400)
    expect((await sync(req('study-plan', 'POST', { action: 'sync', weekKey: '2028-02-28', tasks: [task, task] })))?.status).toBe(400)
    expect(m.task).not.toHaveBeenCalled()
    expect((await sync(req('study-plan', 'POST', { action: 'sync', weekKey: '2028-02-28', tasks: [task] })))?.status).toBe(200)
    expect(m.task).toHaveBeenCalledOnce()
  })
  it('recusa data inválida no edital e nas preferências de prova', async () => {
    expect((await createNotice(req('exam-notices', 'POST', { title: 'Concurso de teste', examDate: '2027-04-31', text: 'CONHECIMENTOS ESPECÍFICOS\n1. Matemática básica aplicada' })))?.status).toBe(400)
    expect((await plan(req('study-plan', 'PUT', { action: 'settings', examName: 'Prova fictícia', examDate: '2027-04-31', availableDays: [1], minutesPerDay: 30, weeklyGoal: 1, notificationsEnabled: false })))?.status).toBe(400)
    expect(m.tx).not.toHaveBeenCalled()
    expect(m.settings).not.toHaveBeenCalled()
  })
  it('mantém dados sadios visíveis mesmo com registros legados malformados e escolhe a tentativa válida mais recente', async () => {
    const syllabus = { sections: [{ id: 's', title: 'Conhecimentos', topics: [{ id: 't', subject: 'Conhecimentos', title: 'Juros compostos' }] }], warnings: [] }
    const date = new Date('2026-12-10')
    m.examFind.mockResolvedValue([{ id: 'bad', title: 'Legado', syllabusJson: 'null', createdAt: date }, { id: 'ok', title: 'Edital válido', syllabusJson: JSON.stringify(syllabus), createdAt: date }])
    m.quizFind.mockResolvedValue([{ id: 'broken', questoesJson: '{}', materials: [] }, { id: 'valid', pdfNome: 'Apostila.pdf', materials: [], questoesJson: JSON.stringify([null, { id: 1, tipo: 'certo_errado', tema: 'Juros compostos', enunciado: 'Juros compostos rendem sobre o saldo', opcoes: ['Certo','Errado'], resposta_correta: 'Certo', justificativa: 'Base acumulada.', dificuldade: 'Fácil' }]) }])
    m.attemptsFind.mockResolvedValue([{ simuladoId: 'valid', respostas: '{' }, { simuladoId: 'valid', respostas: '{"1":"Certo"}' }, { simuladoId: 'valid', respostas: '{"1":"Errado"}' }])
    const response = await notices(req('exam-notices'))
    expect(response?.status).toBe(200)
    const data = (await response!.json()).notices
    expect(data[0].warnings).toHaveLength(1)
    expect(data[1].sections[0].topics[0]).toMatchObject({ questionCount: 1, answeredCount: 1, accuracy: 100 })
    expect(m.attemptsFind).toHaveBeenCalledWith(expect.objectContaining({ orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }))
  })
  it('expõe estado agregado, não detalhes de falha da dependência', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    m.db.mockRejectedValue(new Error('fixture-internal-detail'))
    try {
      const response = await health()
      expect(response.status).toBe(503)
      expect(response.headers.get('cache-control')).toBe('no-store')
      const body = await response.json()
      expect(body).toMatchObject({ status: 'degraded', checks: { database: false } })
      expect(JSON.stringify(body)).not.toContain('fixture-internal-detail')
    } finally { vi.unstubAllEnvs() }
  })
})
