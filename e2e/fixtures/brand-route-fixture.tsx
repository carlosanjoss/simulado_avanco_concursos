import DashboardShell from '@/components/dashboard/DashboardShell'
import DashboardClient from '@/app/dashboard/DashboardClient'
import CurationClient from '@/app/dashboard/admin/curadoria/CurationClient'
import AdminUsersClient from '@/app/dashboard/admin/usuarios/AdminUsersClient'
import ReviewCardsClient from '@/app/dashboard/caderno-erros/ReviewCardsClient'
import ExamNoticesClient from '@/app/dashboard/editais/ExamNoticesClient'
import TodayClient from '@/app/dashboard/hoje/TodayClient'
import MaterialsClient from '@/app/dashboard/materiais/MaterialsClient'
import SubjectsGridClient from '@/app/dashboard/materias/SubjectsGridClient'
import StudyPlanClient from '@/app/dashboard/planos/StudyPlanClient'
import QuestionBankClient from '@/app/dashboard/questoes/QuestionBankClient'
import ReportsClient from '@/app/dashboard/relatorios/ReportsClient'
import NewQuizPage from '@/app/dashboard/novo/page'
import ProfilePage from '@/app/dashboard/perfil/page'
import SimuladoClient from '@/app/dashboard/simulado/[id]/SimuladoClient'
import QuestionEditorClient from '@/app/dashboard/simulado/[id]/editar/QuestionEditorClient'
import { ProFeatureNotice } from '@/components/billing/ProFeatureNotice'
import type { PublicQuestion } from '@/types/quiz'

const questions: PublicQuestion[] = Array.from({ length: 5 }, (_, index) => ({
  id: index + 1, tipo: 'multipla_escolha', tema: 'Matemática', enunciado: 'Enunciado de teste ' + (index + 1),
  opcoes: ['A) Resposta de teste', 'B) Distrator', 'C) Distrator', 'D) Distrator'], dificuldade: 'Fácil',
}))

export function BrandRouteFixture({ panel }: { panel: string }) {
  if (panel === 'novo') return <NewQuizPage />
  if (panel === 'perfil') return <ProfilePage />
  if (panel === 'dashboard') return <DashboardClient simulados={[]} stats={{ answered: 0, remaining: 2, used: 0, limit: 2, isPro: false, unlimited: false, dueReviews: 0, average: 0, completed: 0 }} />
  if (panel === 'simulado') return <SimuladoClient simulado={{
    id: 'fixture', titulo: 'Simulado de homologação', totalQuestoes: questions.length, temasFoco: null,
    pdfNome: 'exemplo.pdf', questoesJson: questions, createdAt: '2026-12-10T00:00:00.000Z', assessmentKind: 'QUIZ',
    examBoard: 'GENERIC', examMode: false, scoringMode: 'STANDARD', timeLimitMinutes: null, pauseAllowed: false, feedbackMode: 'IMMEDIATE',
  }} />

  const panels: Record<string, React.ReactNode> = {
    curadoria: <CurationClient initialItems={[]} />,
    usuarios: <AdminUsersClient />,
    'caderno-erros': <ReviewCardsClient initialCards={[]} candidates={[]} />,
    editais: <ExamNoticesClient />,
    hoje: <TodayClient dateLabel="10 de dezembro" tasks={[]} dueReviews={0} dailyMinutes={0} answeredToday={0} completedToday={0} streak={0} weakTopics={[]} activeQuiz={null} activeNotice={null} />,
    materiais: <MaterialsClient />,
    materias: <section><h1 className="brand-section-title">Matérias</h1><SubjectsGridClient subjects={[{ label: 'Matemática', questions: 10, simulations: 1, latestQuizId: 'fixture' }]} /></section>,
    planos: <StudyPlanClient tasks={[]} weekKey="2026-W50" initialCompleted={[]} settings={{ examName: '', examDate: '', availableDays: [1], minutesPerDay: 30, weeklyGoal: 1, notificationsEnabled: false }} history={[]} streak={0} dueReviews={0} />,
    questoes: <QuestionBankClient questions={[]} />,
    relatorios: <ReportsClient data={{ records: [], dueReviews: 0, benchmark: { available: false, users: 0, attempts: 0, average: null }, goals: { weeklyTarget: 1, weeklyCompleted: 0, monthlyTarget: 4, monthlyCompleted: 0 } }} />,
    editar: <QuestionEditorClient simuladoId="fixture" title="Simulado de teste" initialQuestions={questions.map(question => ({ ...question, resposta_correta: 'A', justificativa: 'Justificativa de teste' }))} locked={false} />,
    'aviso-pro': <ProFeatureNotice title="Recurso avançado" description="Apenas um aviso fictício da homologação." />,
  }

  return <DashboardShell>{panels[panel] ?? null}</DashboardShell>
}
