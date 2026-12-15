import 'server-only'

export const FREE_MONTHLY_QUIZ_LIMIT = 2
export function parseProMonthlyQuizLimit(value: string | undefined): number {
  if (value === undefined) return 30;
  if (!/^\d+$/.test(value)) throw new Error('Invalid PRO_MONTHLY_QUIZ_LIMIT: expected an integer from 1 to 2147483647');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 2_147_483_647) {
    throw new Error('Invalid PRO_MONTHLY_QUIZ_LIMIT: expected an integer from 1 to 2147483647');
  }
  return parsed;
}

export const PRO_MONTHLY_QUIZ_LIMIT = parseProMonthlyQuizLimit(process.env.PRO_MONTHLY_QUIZ_LIMIT)
export const FREE_MAX_QUESTIONS = 20
export const PRO_MAX_QUESTIONS = 50
export const FREE_MATERIAL_LIMIT = 3
export const MAX_MATERIALS_PER_QUIZ = 5

export type CommercialPlanCode = 'FREE' | 'PRO'
export type BillingInterval = 'MONTHLY' | 'ANNUAL'

export interface PlanEntitlements {
  planCode: CommercialPlanCode
  monthlyQuizLimit: number
  maxQuestionsPerQuiz: number
  materialLimit: number | null
  maxMaterialsPerQuiz: number
  ocr: boolean
  questionEditor: boolean
  advancedReports: boolean
  studyPlan: boolean
  reviewNotebook: boolean
  fullQuestionBank: boolean
  examNotice: boolean
  personalizedDiagnostic: boolean
  examBoardModes: boolean
}

export function getPlanMonthlyQuizLimit(planCode?: string | null): number {
  return planCode === 'PRO' ? PRO_MONTHLY_QUIZ_LIMIT : FREE_MONTHLY_QUIZ_LIMIT
}

export function getPlanEntitlements(planCode?: string | null): PlanEntitlements {
  const isPro = planCode === 'PRO'
  return {
    planCode: isPro ? 'PRO' : 'FREE',
    monthlyQuizLimit: getPlanMonthlyQuizLimit(planCode),
    maxQuestionsPerQuiz: isPro ? PRO_MAX_QUESTIONS : FREE_MAX_QUESTIONS,
    materialLimit: isPro ? null : FREE_MATERIAL_LIMIT,
    maxMaterialsPerQuiz: isPro ? MAX_MATERIALS_PER_QUIZ : 1,
    ocr: isPro,
    questionEditor: isPro,
    advancedReports: isPro,
    studyPlan: isPro,
    reviewNotebook: isPro,
    fullQuestionBank: isPro,
    examNotice: isPro,
    personalizedDiagnostic: isPro,
    examBoardModes: isPro,
  }
}

export function isSubscriptionActive(subscription?: { status: string; currentPeriodEnd: Date | null } | null, now = new Date()): boolean {
  if (!subscription || !['ACTIVE', 'CANCELED'].includes(subscription.status)) return false
  if (subscription.status === 'CANCELED' && !subscription.currentPeriodEnd) return false
  return !subscription.currentPeriodEnd || subscription.currentPeriodEnd > now
}

