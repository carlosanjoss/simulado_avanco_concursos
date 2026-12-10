import { describe, expect, it } from 'vitest'
import { getDashboardNextStep } from '@/lib/dashboard-next-step'

describe('dashboard next study action', () => {
  it('starts with a clear action for a new account', () => {
    expect(getDashboardNextStep([], 0)).toMatchObject({ title: 'Crie seu primeiro simulado', href: '/dashboard/novo' })
  })

  it('resumes the most recently active quiz ahead of reviews', () => {
    const older = { id: 'old', titulo: 'Frações', totalQuestoes: 10, tentativa: { concluidoEm: null, currentIndex: 0, updatedAt: '2026-12-09T12:00:00.000Z' } }
    const newer = { ...older, id: 'new', titulo: 'Porcentagem', tentativa: { ...older.tentativa, currentIndex: 3, updatedAt: '2026-12-10T01:00:00.000Z' } }
    expect(getDashboardNextStep([older, newer], 2)).toMatchObject({ title: 'Porcentagem', detail: 'Você parou na questão 4 de 10.', href: '/dashboard/simulado/new', position: 40 })
  })

  it('prioritizes reviews when there is no open attempt', () => {
    const done = { id: 'done', titulo: 'Frações', totalQuestoes: 10, tentativa: { concluidoEm: '2026-12-10T01:00:00.000Z', currentIndex: 9, updatedAt: '2026-12-10T01:00:00.000Z' } }
    expect(getDashboardNextStep([done], 1)).toMatchObject({ mode: 'review', href: '/dashboard/caderno-erros', detail: 'Há 1 questão para revisar no seu caderno de erros.' })
    expect(getDashboardNextStep([done], 0)).toMatchObject({ mode: 'new', href: '/dashboard/novo' })
  })
})
