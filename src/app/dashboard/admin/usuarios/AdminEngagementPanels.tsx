'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { MessageSquareText } from 'lucide-react'

type Feedback = {
  id: string
  questaoId: number
  type: 'incorrect_answer' | 'unclear' | 'not_in_document' | 'other'
  message: string | null
  createdAt: string
  user: { name: string | null; email: string; imageUrl: string | null }
  simulado: { titulo: string; pdfNome: string }
}

export default function AdminEngagementPanels() {
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([])
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(true)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  useEffect(() => {
    async function fetchFeedbacks() {
      setLoadingFeedbacks(true)
      setFeedbackError(null)
      try {
        const response = await fetch('/api/admin/feedbacks', { cache: 'no-store' })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Não foi possível carregar os feedbacks')
        setFeedbacks(data.feedbacks || [])
      } catch (error) {
        setFeedbackError(error instanceof Error ? error.message : 'Não foi possível carregar os feedbacks')
      } finally {
        setLoadingFeedbacks(false)
      }
    }
    void fetchFeedbacks()
  }, [])

  return (
    <section id="feedbacks" className="brand-card mt-6 overflow-hidden !p-0">
      <div className="flex items-center gap-3 border-b border-[var(--av-line)] px-6 py-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><MessageSquareText className="h-5 w-5" /></span>
        <div><h2 className="text-xl font-extrabold tracking-tight">Feedbacks de questões</h2><p className="text-sm brand-muted">Relatos enviados pelos usuários sobre as questões dos simulados.</p></div>
      </div>
      <div role="region" aria-label="Tabela de feedbacks das questões" tabIndex={0} className="dashboard-scrollbar max-h-[min(50vh,460px)] overflow-auto">
        <table className="w-full min-w-[980px] text-sm"><caption className="sr-only">Feedbacks enviados pelos usuários</caption>
          <thead className="sticky top-0 z-10 bg-[var(--av-soft)] text-left font-semibold brand-muted"><tr><th className="px-4 py-3">Usuário</th><th className="px-4 py-3">Simulado</th><th className="px-4 py-3">Questão</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3">Mensagem</th><th className="px-4 py-3">Data</th></tr></thead>
          <tbody className="divide-y divide-[var(--av-line)]">
            {loadingFeedbacks ? <tr><td colSpan={6} className="px-4 py-10 text-center brand-muted">Carregando feedbacks...</td></tr>
              : feedbackError ? <tr><td colSpan={6} className="px-4 py-10 text-center text-red-600">{feedbackError}</td></tr>
                : feedbacks.length === 0 ? <tr><td colSpan={6} className="px-4 py-10 text-center brand-muted">Nenhum feedback reportado ainda.</td></tr>
                  : feedbacks.map((feedback) => <tr key={feedback.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3"><div className="flex items-center gap-2">{feedback.user.imageUrl && <Image src={feedback.user.imageUrl} alt="" width={24} height={24} className="h-6 w-6 rounded-full" />}<div><p className="font-medium">{feedback.user.name || 'Usuário'}</p><p className="text-xs brand-muted">{feedback.user.email}</p></div></div></td>
                    <td className="px-4 py-3"><p className="max-w-[200px] break-words font-medium">{feedback.simulado.titulo}</p><p className="text-xs brand-muted">{feedback.simulado.pdfNome}</p></td>
                    <td className="px-4 py-3 font-mono">#{feedback.questaoId}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${feedback.type === 'incorrect_answer' ? 'bg-red-100 text-red-700' : feedback.type === 'unclear' ? 'bg-amber-100 text-amber-700' : feedback.type === 'not_in_document' ? 'bg-blue-100 text-[var(--av-blue)]' : 'bg-slate-100 text-[var(--av-ink)]'}`}>{feedback.type === 'incorrect_answer' ? 'Resposta incorreta' : feedback.type === 'unclear' ? 'Incompreensível' : feedback.type === 'not_in_document' ? 'Não está no documento' : 'Outro'}</span></td>
                    <td className="px-4 py-3"><p className="min-w-[14rem] max-w-[300px] break-words text-[var(--av-ink)]">{feedback.message || 'Sem mensagem'}</p></td>
                    <td className="whitespace-nowrap px-4 py-3 brand-muted">{new Date(feedback.createdAt).toLocaleString('pt-BR')}</td>
                  </tr>)}
          </tbody>
        </table>
      </div>
    </section>
  )
}
