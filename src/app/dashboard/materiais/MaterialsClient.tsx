'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, FileScan, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

interface Material { id: string; fileName: string; fileSize: number; totalPages: number; ocrPages: number; ocrLanguage: string | null; ocrConfidence: number | null; archivedAt: string | null; lastUsedAt: string | null; createdAt: string }

export default function MaterialsClient() {
  const [materials, setMaterials] = useState<Material[]>([]); const [loading, setLoading] = useState(true); const [showArchived, setShowArchived] = useState(false); const [search, setSearch] = useState('')
  const [plan, setPlan] = useState<{ planCode: 'FREE' | 'PRO'; materialLimit: number | null }>({ planCode: 'FREE', materialLimit: 3 })
  const [page, setPage] = useState(1)
  const [loadError, setLoadError] = useState('')
  const [listVersion, reload] = useState(0)
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set())
  const writes = useRef(new Set<string>())
  const refresh = useCallback(() => reload((version) => version + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      setLoading(true)
      setLoadError('')
      try {
        const response = await fetch(`/api/materials?archived=${showArchived}`, { signal, cache: 'no-store' })
        const data = await response.json()
        if (!response.ok || !Array.isArray(data.materials)) throw new Error(data?.error || 'Erro ao carregar materiais')
        if (signal.aborted) return
        setMaterials(data.materials)
        if (data.access) setPlan(data.access)
      } catch {
        if (!signal.aborted) setLoadError('Não foi possível carregar os materiais.')
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [showArchived, listVersion])
  const filtered = useMemo(() => materials.filter((item) => item.fileName.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR'))), [materials, search])
  const pageSize = 6
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleMaterials = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  async function rename(item: Material) { const fileName = window.prompt('Novo nome do material:', item.fileName)?.trim(); if (!fileName || fileName === item.fileName) return; await mutate(item.id, 'PATCH', { fileName }, 'Material renomeado') }
  async function archive(item: Material) { await mutate(item.id, 'PATCH', { archived: !item.archivedAt }, item.archivedAt ? 'Material restaurado' : 'Material arquivado') }
  async function remove(item: Material) { if (!window.confirm(`Excluir permanentemente “${item.fileName}”? Os simulados já criados serão mantidos, mas o PDF processado não poderá ser reutilizado.`)) return; await mutate(item.id, 'DELETE', undefined, 'Material excluído') }
  async function mutate(id: string, method: 'PATCH' | 'DELETE', body: object | undefined, success: string) {
    if (writes.current.has(id)) return
    writes.current.add(id)
    setBusyIds(new Set(writes.current))
    try {
      const response = await fetch(`/api/materials/${id}`, {
        method, headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || 'Não foi possível alterar o material.')
      }
      toast.success(success)
      refresh()
    } catch (error) {
      toast.error(error instanceof Error && error.name !== 'TypeError' ? error.message : 'Não foi possível alterar o material. Verifique sua conexão.')
    } finally {
      writes.current.delete(id)
      setBusyIds(new Set(writes.current))
    }
  }
  const activeCount = materials.filter((item) => !item.archivedAt).length
  return <div className="brand-study work-page work-materials mx-auto max-w-7xl p-4 pb-10 sm:p-6 lg:p-7"><header className="brand-card flex flex-wrap items-end justify-between gap-4 !border-l-4 !border-l-[var(--av-blue)]"><div><p className="brand-kicker">Conteúdo reutilizável</p><h1 className="brand-section-title">Meus materiais</h1><p className="mt-2 brand-muted">Seus PDFs processados ficam disponíveis para criar novos simulados sem novo envio.</p>{plan.materialLimit !== null && <p className="mt-2 text-sm font-bold text-[var(--av-blue)]">Plano Grátis: {activeCount} de {plan.materialLimit} materiais ativos.</p>}</div><Link href="/dashboard/novo" className="brand-cta gap-2"><Plus className="h-5 w-5" /> Adicionar material</Link></header>
    <section className="work-library-filter mt-7 flex flex-col gap-3 rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] p-4 sm:flex-row"><label className="relative flex-1"><Search className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" /><span className="sr-only">Buscar material</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Buscar pelo nome do PDF" className="w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-paper)] py-3 pl-11 pr-4 outline-none focus:ring-2 focus:ring-[var(--av-action)]" /></label><button onClick={() => { setShowArchived((value) => !value); setPage(1) }} className={`rounded-xl border px-4 py-3 text-sm font-black ${showArchived ? 'border-[var(--av-blue)] bg-[var(--av-soft)] text-[var(--av-blue)]' : 'border-[var(--av-line)]'}`}>{showArchived ? 'Ocultar arquivados' : 'Mostrar arquivados'}</button></section>
    {loading ? <div role="status" className="mt-10 text-center font-bold brand-muted">Carregando materiais...</div> : loadError ? <section className="brand-state mt-6" data-tone="error"><p role="alert">{loadError}</p><button type="button" onClick={refresh} className="brand-cta brand-secondary mt-2">Tentar novamente</button></section> : filtered.length ? <><div className="mt-5 flex items-center justify-between gap-3"><p className="text-sm font-bold brand-muted">{filtered.length} {filtered.length === 1 ? 'material' : 'materiais'}</p>{pageCount > 1 && <p className="text-sm brand-muted">Página {currentPage} de {pageCount}</p>}</div><section className="work-bookshelf mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visibleMaterials.map((item) => <article key={item.id} className={`rounded-lg border bg-[var(--av-surface)] p-5 ${item.archivedAt ? 'border-[var(--av-line)] opacity-70' : 'border-[var(--av-line)]'}`}><div className="flex items-start justify-between gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">{item.ocrPages ? <FileScan className="h-6 w-6" /> : <FileText className="h-6 w-6" />}</span>{item.archivedAt && <span className="rounded-full bg-[var(--av-soft)] px-3 py-1 text-xs font-bold brand-muted">Arquivado</span>}</div><h2 className="mt-4 truncate text-lg font-black" title={item.fileName}>{item.fileName}</h2><p className="mt-2 text-sm brand-muted">{item.totalPages} páginas · {(item.fileSize / 1024 / 1024).toFixed(2)} MB</p><p className="mt-1 text-xs text-slate-400">{item.ocrPages ? `OCR usado em ${item.ocrPages} página(s)` : 'Texto digital extraído'}</p><div className="mt-5 flex flex-wrap gap-2">{!item.archivedAt && <Link href={`/dashboard/novo?material=${item.id}`} className="rounded-xl bg-[var(--av-action)] px-4 py-2 text-sm font-black text-white">Criar simulado</Link>}<button disabled={busyIds.has(item.id)} onClick={() => rename(item)} className="rounded-xl border border-[var(--av-line)] p-2.5" aria-label="Renomear"><Pencil className="h-4 w-4" /></button><button disabled={busyIds.has(item.id)} onClick={() => archive(item)} className="rounded-xl border border-[var(--av-line)] p-2.5" aria-label={item.archivedAt ? 'Restaurar' : 'Arquivar'}>{item.archivedAt ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}</button><button disabled={busyIds.has(item.id)} onClick={() => remove(item)} className="rounded-xl border border-red-200 p-2.5 text-red-600" aria-label="Excluir"><Trash2 className="h-4 w-4" /></button></div></article>)}</section>{pageCount > 1 && <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Paginação de materiais"><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage === 1} className="inline-flex items-center gap-1 rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-2.5 text-sm font-bold disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Anterior</button><span className="text-sm font-bold brand-muted">{currentPage} de {pageCount}</span><button type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={currentPage === pageCount} className="inline-flex items-center gap-1 rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-2.5 text-sm font-bold disabled:opacity-40">Próxima <ChevronRight className="h-4 w-4" /></button></nav>}</> : <section className="mt-7 rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] p-12 text-center"><FileText className="mx-auto h-12 w-12 text-blue-600" /><h2 className="mt-4 text-xl font-black">Nenhum material encontrado</h2><p className="mt-2 brand-muted">Envie um PDF no criador de simulados para adicioná-lo à biblioteca.</p></section>}
  </div>
}
