'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, BookOpenCheck, CalendarDays, ChevronDown, FileSearch, Layers3, Loader2, Plus, Search, Trash2, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'

interface Topic { id: string; subject: string; title: string; questionCount: number; answeredCount: number; accuracy: number | null; studied: boolean; materials: string[] }
interface Notice { id: string; title: string; examDate: string | null; sourceFileName: string | null; active: boolean; progress: number; missingMaterials: number; warnings: string[]; sections: Array<{ id: string; title: string; topics: Topic[] }> }

async function extractPdfText(file: File, onProgress: (message: string) => void) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress(`Lendo página ${pageNumber} de ${pdf.numPages}...`)
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
      page.cleanup()
    }
    return pages.join('\n')
  } finally {
    await task.destroy().catch(() => undefined)
  }
}

export default function ExamNoticesClient() {
  const [notices, setNotices] = useState<Notice[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const write = useRef(false)
  const [loadError, setLoadError] = useState('')
  const [progress, setProgress] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [examDate, setExamDate] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [topicQuery, setTopicQuery] = useState('')

  const load = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const response = await fetch('/api/exam-notices')
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Falha ao carregar editais')
      setNotices(data.notices || [])
    } catch { setLoadError('Não foi possível carregar os editais.') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const active = useMemo(() => notices.find((notice) => notice.active) || notices[0], [notices])
  const activeTopicCount = useMemo(() => active?.sections.reduce((sum, section) => sum + section.topics.length, 0) || 0, [active])
  const searchResultCount = useMemo(() => {
    if (!active) return 0
    const query = topicQuery.trim().toLocaleLowerCase('pt-BR')
    if (!query) return activeTopicCount
    return active.sections.reduce((sum, section) => sum + section.topics.filter((topic) => `${section.title} ${topic.subject} ${topic.title}`.toLocaleLowerCase('pt-BR').includes(query)).length, 0)
  }, [active, activeTopicCount, topicQuery])

  const save = async () => {
    if (write.current) return
    if (!title.trim()) return toast.error('Informe o nome do concurso ou edital.')
    write.current = true
    setSaving(true)
    try {
      let extracted = text.trim()
      if (file) extracted = await extractPdfText(file, setProgress)
      if (extracted.length < 30) throw new Error('Envie um PDF com texto selecionável ou cole o conteúdo programático.')
      setProgress('Organizando disciplinas e assuntos...')
      const response = await fetch('/api/exam-notices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: title.trim(), examDate: examDate || null, sourceFileName: file?.name || null, text: extracted }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Falha ao analisar o edital')
      toast.success(`${data.topicCount} tópicos identificados sem nova chamada de IA.`)
      setTitle(''); setExamDate(''); setFile(null); setText(''); setShowForm(false)
      await load()
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Falha ao analisar o edital') }
    finally { write.current = false; setSaving(false); setProgress('') }
  }

  const update = async (id: string, action: 'activate' | 'remove') => {
    if (write.current) return
    write.current = true
    setSaving(true)
    try {
      const response = await fetch('/api/exam-notices', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, active: action === 'activate' || undefined, remove: action === 'remove' || undefined }) })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || 'Não foi possível atualizar o edital.')
      }
      await load()
    } catch (error) {
      toast.error(error instanceof Error && error.name !== 'TypeError' ? error.message : 'Não foi possível atualizar o edital. Verifique sua conexão.')
    } finally {
      write.current = false
      setSaving(false)
    }
  }

  return <div className="brand-study work-page work-notices mx-auto max-w-7xl p-4 pb-12 sm:p-6 lg:p-8">
    <section className="brand-card work-section-banner !border-l-4 !border-l-[var(--av-blue)] print:shadow-none">
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <p className="brand-kicker">Planejamento Pro</p>
          <h1 className="brand-section-title">Meus editais</h1>
          <p className="mt-3 max-w-xl leading-relaxed brand-muted">Pesquise rapidamente disciplinas, regras, datas e qualquer informação dentro dos seus editais.</p>
        </div>
        <button aria-expanded={showForm} onClick={() => setShowForm((value) => !value)} className="brand-cta shrink-0 gap-2"><Plus className="h-5 w-5" /> {showForm ? 'Fechar formulário' : 'Adicionar edital'}</button>
      </div>
    </section>

    {showForm && <section className="mt-5 rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] p-5 sm:p-6">
      <div><h2 className="text-xl font-black">Adicionar edital</h2><p className="mt-1 text-sm brand-muted">Envie o arquivo completo ou cole apenas o conteúdo programático.</p></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Concurso ou cargo<input value={title} onChange={(event) => setTitle(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--av-line)] px-4 py-3 dark:bg-slate-950" placeholder="Ex.: Analista do TRT" /></label><label className="text-sm font-bold">Data da prova (opcional)<input type="date" value={examDate} onChange={(event) => setExamDate(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--av-line)] px-4 py-3 dark:bg-slate-950" /></label></div>
      <label className="mt-4 flex cursor-pointer items-center justify-center gap-3 rounded-lg border-2 border-dashed border-blue-200 bg-blue-50/50 p-6 text-center font-bold text-blue-900 transition hover:border-blue-400 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200"><UploadCloud className="h-6 w-6" /><span>{file ? file.name : 'Selecionar edital em PDF'}</span><input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>
      <div className="my-4 flex items-center gap-3 text-xs font-black uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />ou cole o conteúdo<span className="h-px flex-1 bg-slate-200" /></div>
      <textarea value={text} onChange={(event) => setText(event.target.value)} rows={7} className="w-full rounded-xl border border-[var(--av-line)] p-4 dark:bg-slate-950" placeholder="Cole aqui apenas a seção de conteúdo programático se o PDF for digitalizado ou não permitir seleção de texto." />
      <button onClick={save} disabled={saving || (!file && text.trim().length < 30)} className="brand-cta mt-4 gap-2">{saving && <Loader2 className="h-4 w-4 animate-spin" />}{progress || 'Analisar edital'}</button>
    </section>}

    {loading ? <div className="flex min-h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[var(--av-blue)]" /></div> : loadError ? <section className="brand-state mt-6" data-tone="error"><p role="alert">{loadError}</p><button type="button" className="brand-cta brand-secondary" onClick={() => void load()}>Tentar novamente</button></section> : !active ? <section className="mt-6 rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] p-12 text-center"><FileSearch className="mx-auto h-12 w-12 text-[var(--av-blue)]" /><h2 className="mt-4 text-xl font-black">Adicione seu primeiro edital</h2><p className="mt-2 brand-muted">O processamento inicial é local e não consome tokens de geração.</p></section> : <>
      <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[[BookOpenCheck,activeTopicCount,'Tópicos indexados'],[Layers3,active.sections.length,'Seções encontradas'],[CalendarDays,active.examDate ? new Date(`${active.examDate}T12:00:00`).toLocaleDateString('pt-BR') : 'Não definida','Data da prova'],[FileSearch,active.sourceFileName ? 'PDF' : 'Texto','Origem do edital']].map(([Icon,value,label]) => { const I = Icon as typeof BookOpenCheck; return <article key={String(label)} className="rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] p-5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--av-soft)] text-[var(--av-blue)] dark:bg-blue-950/50 dark:text-blue-300"><I className="h-5 w-5" /></span><p className="mt-4 text-2xl font-black">{String(value)}</p><p className="text-sm brand-muted">{String(label)}</p></article> })}</section>

      <section className="mt-5 overflow-hidden rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)]">
        <div className="border-b border-[var(--av-line)] p-5 sm:p-7">
          <div className="min-w-0"><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">Edital ativo</span><h2 className="mt-3 truncate text-2xl font-black">{active.title}</h2><p className="mt-1 truncate text-sm brand-muted">{active.sourceFileName || 'Conteúdo colado manualmente'}</p></div>

          {active.warnings.length > 0 && <div className="mt-5 flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-black">Revise a organização automática</p><p className="mt-1">{active.warnings[0]}</p></div></div>}

          <div className="mt-5 rounded-2xl bg-[var(--av-soft)] p-4 dark:bg-blue-950/30">
            <p className="mb-3 text-sm font-black text-blue-950 dark:text-blue-100">Pesquisar neste edital</p>
            <label className="relative block"><Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-blue-600" /><span className="sr-only">Pesquisar no edital</span><input value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} className="w-full rounded-xl border border-blue-200 bg-[var(--av-surface)] py-3.5 pl-12 pr-28 text-sm outline-none transition focus:border-[var(--av-blue)] focus:ring-4 focus:ring-[var(--av-soft)] dark:border-blue-900 dark:bg-slate-950 dark:focus:ring-blue-950" placeholder="Digite uma disciplina, lei, cargo, data ou palavra-chave..." /><span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">{searchResultCount} resultado{searchResultCount === 1 ? '' : 's'}</span></label>
          </div>
        </div>

        <div className="space-y-3 p-4 sm:p-5">{active.sections.map((section, sectionIndex) => <ExamTopicsSection key={`${section.id}-${sectionIndex}`} section={section} sectionIndex={sectionIndex} query={topicQuery} />)}</div>
      </section>

      {notices.length > 1 && <section className="mt-5 rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] p-5 sm:p-6"><h2 className="font-black">Outros editais</h2><p className="mt-1 text-sm brand-muted">Alterne o edital usado no planejamento.</p><div className="mt-4 divide-y divide-[var(--av-line)]">{notices.filter((notice) => notice.id !== active.id).map((notice) => <div key={notice.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="truncate font-bold">{notice.title}</p><p className="text-xs brand-muted">{notice.progress}% coberto</p></div><div className="flex gap-2"><button disabled={saving} onClick={() => update(notice.id, 'activate')} className="rounded-lg border border-[var(--av-line)] px-3 py-2 text-sm font-bold">Ativar</button><button disabled={saving} onClick={() => update(notice.id, 'remove')} aria-label={`Excluir ${notice.title}`} className="rounded-lg p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"><Trash2 className="h-4 w-4" /></button></div></div>)}</div></section>}
    </>}
  </div>
}

function ExamTopicsSection({ section, sectionIndex, query }: {
  section: Notice['sections'][number]
  sectionIndex: number
  query: string
}) {
  const [visibleCount, setVisibleCount] = useState(10)
  const [open, setOpen] = useState(sectionIndex === 0)
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR')
  const filteredTopics = useMemo(() => section.topics.filter((topic) => {
    return !normalizedQuery || `${section.title} ${topic.subject} ${topic.title}`.toLocaleLowerCase('pt-BR').includes(normalizedQuery)
  }), [normalizedQuery, section.title, section.topics])
  const visibleTopics = filteredTopics.slice(0, visibleCount)

  useEffect(() => { setVisibleCount(10) }, [normalizedQuery])

  return <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)]">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 sm:px-5">
      <div className="min-w-0"><h3 className="truncate font-black">{section.title}</h3><p className="mt-1 text-xs brand-muted">{filteredTopics.length} de {section.topics.length} tópico{section.topics.length === 1 ? '' : 's'}</p></div>
      <span className="flex shrink-0 items-center gap-2 text-xs font-bold brand-muted"><span className="hidden sm:inline">Ver conteúdo</span><ChevronDown className="h-4 w-4 transition group-open:rotate-180" /></span>
    </summary>
    <div className="border-t border-[var(--av-line)] p-3 sm:p-4">
      {visibleTopics.length ? <div className="grid gap-2.5">{visibleTopics.map((topic, topicIndex) => <article key={`${section.id}-${topic.id}-${topicIndex}`} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border border-[var(--av-line)] bg-[var(--av-paper)] p-4 dark:bg-slate-950/60">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--av-surface)] text-xs font-black text-[var(--av-blue)] dark:text-blue-300">{topicIndex + 1}</span>
        <div className="min-w-0"><p className="font-bold leading-relaxed" title={topic.title}>{topic.title}</p>{topic.subject && topic.subject !== section.title && <p className="mt-2 text-xs font-semibold brand-muted">{topic.subject}</p>}</div>
      </article>)}</div> : <div className="rounded-2xl bg-[var(--av-paper)] p-8 text-center dark:bg-slate-950/60"><Search className="mx-auto h-7 w-7 text-slate-400" /><p className="mt-3 font-bold">Nenhum resultado encontrado</p><p className="mt-1 text-sm brand-muted">Tente outra palavra-chave ou uma busca mais curta.</p></div>}
      {visibleCount < filteredTopics.length && <button type="button" onClick={() => setVisibleCount((count) => count + 10)} className="mt-4 w-full rounded-xl border border-[var(--av-line)] px-4 py-3 text-sm font-black text-[var(--av-blue)] transition hover:bg-[var(--av-soft)] dark:text-blue-300 dark:hover:bg-blue-950/30">Mostrar mais {Math.min(10, filteredTopics.length - visibleCount)} tópicos</button>}
      {filteredTopics.length > 0 && <p className="mt-3 text-center text-xs text-slate-400">Exibindo {visibleTopics.length} de {filteredTopics.length} tópicos</p>}
    </div>
  </details>
}
