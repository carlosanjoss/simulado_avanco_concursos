interface StudyQuiz {
  id: string
  titulo: string
  totalQuestoes: number
  tentativa: { concluidoEm: string | null; currentIndex: number; updatedAt: string } | null
}

export function getDashboardNextStep(quizzes: StudyQuiz[], dueReviews: number) {
  const ongoing = quizzes.reduce<StudyQuiz | null>((latest, quiz) => {
    if (!quiz.tentativa || quiz.tentativa.concluidoEm) return latest
    return !latest?.tentativa || quiz.tentativa.updatedAt > latest.tentativa.updatedAt ? quiz : latest
  }, null)
  if (ongoing?.tentativa) {
    const total = Math.max(1, ongoing.totalQuestoes)
    const index = Math.max(0, Math.min(total - 1, ongoing.tentativa.currentIndex))
    return {
      mode: 'resume',
      badge: 'Em andamento',
      title: ongoing.titulo,
      detail: 'Você parou na questão ' + (index + 1) + ' de ' + total + '.',
      action: 'Continuar simulado',
      href: '/dashboard/simulado/' + ongoing.id,
      position: Math.round(((index + 1) / total) * 100),
    }
  }
  if (dueReviews > 0) {
    return {
      mode: 'review',
      badge: 'Revisão pendente',
      title: 'Revise o que ainda gera dúvida',
      detail: dueReviews === 1 ? 'Há 1 questão para revisar no seu caderno de erros.' : 'Há ' + dueReviews + ' questões para revisar no seu caderno de erros.',
      action: 'Abrir caderno de erros',
      href: '/dashboard/caderno-erros',
    }
  }
  const first = quizzes.length === 0
  return {
    mode: first ? 'first' : 'new',
    badge: first ? 'Primeiro acesso' : 'Próximo treino',
    title: first ? 'Crie seu primeiro simulado' : 'Comece um novo treino',
    detail: 'Envie um PDF e escolha os assuntos que quer praticar.',
    action: 'Criar simulado',
    href: '/dashboard/novo',
  }
}
