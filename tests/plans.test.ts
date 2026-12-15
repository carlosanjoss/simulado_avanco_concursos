import { parseProMonthlyQuizLimit } from '@/lib/plans'
import { describe, expect, it } from 'vitest'
import { getPlanEntitlements } from '@/lib/plans'

describe('plan entitlements', () => {
  it('keeps the free plan within the commercial limits', () => {
    expect(getPlanEntitlements('FREE')).toMatchObject({
      planCode: 'FREE', monthlyQuizLimit: 2, maxQuestionsPerQuiz: 20,
      materialLimit: 3, maxMaterialsPerQuiz: 1, ocr: false,
      questionEditor: false, advancedReports: false, studyPlan: false,
      reviewNotebook: false, fullQuestionBank: false,
    })
  })

  it('unlocks the advanced product for Pro subscribers', () => {
    expect(getPlanEntitlements('PRO')).toMatchObject({
      planCode: 'PRO', monthlyQuizLimit: 30, maxQuestionsPerQuiz: 50,
      materialLimit: null, maxMaterialsPerQuiz: 5, ocr: true,
      questionEditor: true, advancedReports: true, studyPlan: true,
      reviewNotebook: true, fullQuestionBank: true,
    })
  })
})

it('validates configured Pro quota rather than accepting zero, fraction, or overflow', () => {
  expect(parseProMonthlyQuizLimit(undefined)).toBe(30)
  expect(parseProMonthlyQuizLimit('50')).toBe(50)
  for (const value of ['', '0', '-1', '4.2', 'oops', '2147483648']) {
    expect(() => parseProMonthlyQuizLimit(value)).toThrow('Invalid PRO_MONTHLY_QUIZ_LIMIT')
  }
})