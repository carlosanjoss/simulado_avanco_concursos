'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, RefreshCw, Save } from 'lucide-react'
import { toast } from 'sonner'
import type { Question } from '@/types/quiz'

export default function QuestionEditorClient({ simuladoId, title, initialQuestions, locked }: { simuladoId: string; title: string; initialQuestions: Question[]; locked: boolean }) {
  const [questions, setQuestions] = useState(initialQuestions)
  const [selected, setSelected] = useState(0)
  const [saving, setSaving] = useState(false)
  const question = questions[selected]
  const supportsEditing = question?.tipo === 'multipla_escolha' && question.opcoes.length === 4

  const update = (value: Partial<Question>) => setQuestions((current) => current.map((item, index) => index === selected ? { ...item, ...value } : item))

  async function submit(method: 'PATCH' | 'POST') {
    if (!question || (method === 'PATCH' && !supportsEditing)) return
    setSaving(true)
    try {
      const response = await fetch(`/api/simulados/${simuladoId}/questions/${question.id}`, { method, headers: { 'Content-Type': 'application/json' }, ...(method === 'PATCH' ? { body: JSON.stringify({ tema: question.tema, enunciado: question.enunciado, opcoes: question.opcoes, resposta_correta: question.resposta_correta, justificativa: question.justificativa, dificuldade: question.dificuldade }) } : {}) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setQuestions((current) => current.map((item) => item.id === question.id ? data.question : item))
      toast.success(method === 'PATCH' ? 'Questão salva' : 'Questão regenerada')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível atualizar a questão')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="brand-study work-page work-editor mx-auto max-w-6xl p-4 pb-10 sm:p-7">
      <Link href={`/dashboard/simulado/${simuladoId}`} className="inline-flex min-h-10 items-center gap-2 font-semibold text-[var(--av-blue)]"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Voltar ao simulado</Link>
      <header className="work-section-banner mt-4">
        <p className="brand-kicker">Editor de questões</p>
        <h1 className="brand-section-title break-words !text-[clamp(1.9rem,4vw,2.8rem)]">{title}</h1>
      </header>
      {locked || !question ? (
        <section className="brand-card mt-6">
          <h2 className="text-xl font-semibold">{locked ? 'Edição bloqueada' : 'Nenhuma questão para editar'}</h2>
          <p className="brand-muted mt-2">{locked ? 'Este simulado tem uma tentativa concluída. As questões foram mantidas para preservar o histórico.' : 'Este simulado não possui questões disponíveis.'}</p>
        </section>
      ) : (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
          <nav aria-label="Questões do editor" className="brand-card dashboard-scrollbar flex min-w-0 gap-2 overflow-x-auto !p-3 lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-8rem)] lg:self-start lg:overflow-auto">
            {questions.map((item, index) => <button type="button" key={item.id} aria-current={index === selected ? 'true' : undefined} onClick={() => setSelected(index)} className={`min-h-11 min-w-32 shrink-0 rounded-lg px-3 py-2 text-left text-sm font-semibold lg:mb-2 lg:w-full ${index === selected ? 'bg-blue-900 text-white' : 'hover:bg-[var(--av-soft)]'}`}>Questão {item.id}<span title={item.tema} className="mt-1 block max-w-36 truncate text-xs lg:max-w-none">{item.tema}</span></button>)}
          </nav>
          <section className="brand-card min-w-0" aria-labelledby="editor-question-title">
            <h2 id="editor-question-title" className="text-xl font-semibold">Questão {question.id}</h2>
            {!supportsEditing ? <>
              <p className="brand-muted mt-2">A edição manual aceita apenas questões de múltipla escolha com quatro alternativas. Você pode consultar a questão ou usar a regeneração, que pode mudar seu formato.</p>
              <p className="mt-5 break-words">{question.enunciado}</p>
              {question.opcoes.length > 0 && <ul className="mt-4 space-y-2">{question.opcoes.map((option, index) => <li key={index} className="break-words">{option}</li>)}</ul>}
              <p className="mt-5 break-words"><strong>Resposta correta:</strong> {question.resposta_correta}</p>
              <div className="mt-4">
                <button type="button" disabled={saving} onClick={() => submit('POST')} className="brand-cta brand-secondary gap-2"><RefreshCw className="h-4 w-4" aria-hidden="true" /> Regenerar com IA</button>
              </div>
            </> : <>
              <fieldset disabled={saving} className="min-w-0">
                <legend className="sr-only">Conteúdo da questão</legend>
                <div className="grid gap-x-4 sm:grid-cols-2">
                  <Field label="Tema"><input value={question.tema} onChange={(e) => update({ tema: e.target.value })} className="input" /></Field>
                  <Field label="Dificuldade"><select value={question.dificuldade} onChange={(e) => update({ dificuldade: e.target.value as Question['dificuldade'] })} className="input"><option>Fácil</option><option>Médio</option><option>Avançado</option></select></Field>
                </div>
                <Field label="Enunciado"><textarea rows={5} value={question.enunciado} onChange={(e) => update({ enunciado: e.target.value })} className="input" /></Field>
                <div className="grid gap-x-4 sm:grid-cols-2">{question.opcoes.map((option, index) => <Field key={index} label={`Alternativa ${String.fromCharCode(65 + index)}`}><textarea rows={3} value={option.replace(/^[A-D]\)\s*/i, '')} onChange={(e) => update({ opcoes: question.opcoes.map((item, itemIndex) => itemIndex === index ? `${String.fromCharCode(65 + index)}) ${e.target.value}` : item) })} className="input" /></Field>)}</div>
                <Field label="Resposta correta"><select value={question.resposta_correta} onChange={(e) => update({ resposta_correta: e.target.value })} className="input"><option>A</option><option>B</option><option>C</option><option>D</option></select></Field>
                <Field label="Justificativa"><textarea rows={6} value={question.justificativa} onChange={(e) => update({ justificativa: e.target.value })} className="input" /></Field>
              </fieldset>
              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" disabled={saving} onClick={() => submit('PATCH')} className="brand-cta gap-2"><Save className="h-4 w-4" aria-hidden="true" /> Salvar alterações</button>
                <button type="button" disabled={saving} onClick={() => submit('POST')} className="brand-cta brand-secondary gap-2"><RefreshCw className="h-4 w-4" aria-hidden="true" /> Regenerar com IA</button>
              </div>
            </>}
            {saving && <p className="brand-muted mt-3 text-sm" role="status">Atualizando questão…</p>}
          </section>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="mt-4 block min-w-0 text-sm font-semibold text-[var(--av-ink)]">
    {label}
    <span className="mt-2 block [&_.input]:w-full [&_.input]:min-w-0 [&_.input]:rounded-lg [&_.input]:border [&_.input]:border-[var(--av-control)] [&_.input]:bg-[var(--av-surface)] [&_.input]:px-4 [&_.input]:py-3 [&_.input]:font-normal [&_.input]:focus-visible:ring-2 [&_.input]:focus-visible:ring-blue-700">{children}</span>
  </label>
}
