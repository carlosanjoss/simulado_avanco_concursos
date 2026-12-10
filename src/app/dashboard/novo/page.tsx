'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDropzone } from 'react-dropzone';
import { ArrowLeft, BrainCircuit, Check, FileText, LibraryBig, Loader2, Sparkles, UploadCloud, X } from 'lucide-react';
import { toast } from 'sonner';
import DashboardShell from '@/components/dashboard/DashboardShell';
import { readGenerationStream, type GenerationProgress } from '@/lib/client/generation-stream';
import { clearPendingPdf, loadPendingPdf, processPdfInBrowser, savePendingPdf, type PdfProcessingProgress } from '@/lib/client/pdf-batch-processor';
import type { OcrLanguage } from '@/lib/ocr';

interface StoredMaterial { id: string; fileName: string; fileSize: number; totalPages: number; ocrPages: number }
interface PlanAccess { planCode: 'FREE' | 'PRO'; maxQuestionsPerQuiz: number; materialLimit: number | null; maxMaterialsPerQuiz: number; ocr: boolean; examBoardModes?: boolean }
interface OcrReviewRequest { pageNumber: number; text: string; confidence: number; reason: 'empty' | 'partial'; resolve: (result: { text: string; reviewed: boolean }) => void }

function allocateQuestions(total: number, ids: string[], weights: Record<string, number>) {
  if (ids.length === 0) return [];
  if (ids.length === 1) return [total];
  const safeWeights = ids.map((id) => Math.max(1, Math.min(100, weights[id] || 1)));
  const remaining = total - ids.length;
  const weightTotal = safeWeights.reduce((sum, weight) => sum + weight, 0);
  const raw = safeWeights.map((weight) => remaining * weight / weightTotal);
  const result = raw.map((value) => 1 + Math.floor(value));
  const priority = raw.map((value, index) => ({ index, fraction: value - Math.floor(value) })).sort((a, b) => b.fraction - a.fraction);
  const pending = total - result.reduce((sum, value) => sum + value, 0);
  for (let index = 0; index < pending; index += 1) result[priority[index].index] += 1;
  return result;
}

export default function NovoSimuladoPage() {
  const router = useRouter();
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [focusTopics, setFocusTopics] = useState('');
  const [questionCount, setQuestionCount] = useState(20);
  const [difficulty, setDifficulty] = useState<'Fácil' | 'Médio' | 'Avançado' | 'Misto'>('Misto');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<GenerationProgress | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [unlimited, setUnlimited] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [batchProcessingAvailable, setBatchProcessingAvailable] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<PdfProcessingProgress | null>(null);
  const [materials, setMaterials] = useState<StoredMaterial[]>([]);
  const [materialError, setMaterialError] = useState('');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [materialWeights, setMaterialWeights] = useState<Record<string, number>>({});
  const [access, setAccess] = useState<PlanAccess>({ planCode: 'FREE', maxQuestionsPerQuiz: 20, materialLimit: 3, maxMaterialsPerQuiz: 1, ocr: false, examBoardModes: false });
  const [ocrLanguage, setOcrLanguage] = useState<OcrLanguage>('por');
  const [reviewOcrText, setReviewOcrText] = useState(false);
  const [ocrReview, setOcrReview] = useState<OcrReviewRequest | null>(null);
  const [ocrReviewText, setOcrReviewText] = useState('');
  const [examBoard, setExamBoard] = useState<'GENERIC' | 'CEBRASPE' | 'FGV' | 'FCC' | 'VUNESP' | 'AOCP'>('GENERIC');
  const [answerFormat, setAnswerFormat] = useState<'FOUR_OPTIONS' | 'FIVE_OPTIONS' | 'TRUE_FALSE'>('FOUR_OPTIONS');
  const [examMode, setExamMode] = useState(false);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(0);
  const [pauseAllowed, setPauseAllowed] = useState(true);
  const [assessmentKind, setAssessmentKind] = useState<'PRACTICE' | 'DIAGNOSTIC'>('PRACTICE');
  const [examNoticeId, setExamNoticeId] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/usage').then((response) => response.json()),
      fetch('/api/providers').then((response) => response.json()),
      fetch('/api/materials').then((response) => response.json()),
    ]).then(([usage, providerData, materialData]) => {
      if (usage.success) {
        setRemaining(usage.remaining);
        setUnlimited(Boolean(usage.unlimited));
        if (usage.access) {
          setAccess(usage.access);
          setQuestionCount((current) => Math.min(current, usage.access.maxQuestionsPerQuiz));
        }
      }
      setAiAvailable(Boolean(providerData.providers?.some((provider: { available: boolean }) => provider.available)));
      setBatchProcessingAvailable(Boolean(providerData.pdfBatchProcessing));
      setMaterialError(typeof materialData.error === 'string' ? materialData.error : '');
      const available = (materialData.materials || []) as StoredMaterial[];
      setMaterials(available);
      const requestedMaterial = new URLSearchParams(window.location.search).get('material');
      if (requestedMaterial && available.some((item) => item.id === requestedMaterial)) { setSelectedMaterialIds([requestedMaterial]); setMaterialWeights({ [requestedMaterial]: 1 }); }
      const requestedFocus = new URLSearchParams(window.location.search).get('focus');
      if (requestedFocus) setFocusTopics(requestedFocus.slice(0, 500));
      const params = new URLSearchParams(window.location.search);
      if (params.get('diagnostic') === '1') { setAssessmentKind('DIAGNOSTIC'); setExamMode(true); setQuestionCount(10); }
      if (params.get('edital')) setExamNoticeId(params.get('edital')!.slice(0, 120));
    }).catch(() => setAiAvailable(false));
  }, []);

  useEffect(() => {
    loadPendingPdf().then((pending) => {
      if (!pending) return;
      setPdfFile((current) => current || pending.file);
      setOcrLanguage(pending.language);
      toast.info('Encontramos um PDF interrompido. Você pode continuar o processamento de onde parou.');
    }).catch(() => undefined);
  }, []);

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: unknown[]) => {
    if (rejectedFiles.length > 0 || !acceptedFiles[0]) {
      toast.error('Envie um arquivo PDF válido de até 20 MB.');
      return;
    }
    setPdfFile(acceptedFiles[0]);
    clearPendingPdf().catch(() => undefined);
    setSelectedMaterialIds([]);
    setMaterialWeights({});
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxSize: 20 * 1024 * 1024,
    multiple: false,
  });
  const materialAllocations = allocateQuestions(questionCount, selectedMaterialIds, materialWeights);

  const generateQuiz = async () => {
    const selectedMaterials = materials.filter((item) => selectedMaterialIds.includes(item.id));
    if (!pdfFile && !selectedMaterials.length) return toast.error('Selecione ao menos um material ou envie um PDF antes de continuar.');
    if (remaining === 0) return toast.error('Você atingiu seu limite de gerações deste mês.');

    setIsGenerating(true);
    setGenerationProgress(null);
    setPdfProgress(null);
    try {
      const formData = new FormData();
      if (selectedMaterials.length) {
        formData.append('documentIds', JSON.stringify(selectedMaterials.map((item) => item.id)));
        formData.append('materialWeights', JSON.stringify(Object.fromEntries(selectedMaterials.map((item) => [item.id, materialWeights[item.id] || 1]))));
        formData.append('ocrUsed', String(selectedMaterials.some((item) => item.ocrPages > 0)));
      } else if (batchProcessingAvailable && pdfFile) {
        await savePendingPdf(pdfFile, ocrLanguage);
        const processed = await processPdfInBrowser(pdfFile, setPdfProgress, {
          allowOcr: access.ocr,
          ocrLanguage,
          reviewOcrPage: async (page) => {
            if (!reviewOcrText && page.confidence >= 60) return { text: page.text, reviewed: false };
            return new Promise((resolve) => { setOcrReviewText(page.text); setOcrReview({ ...page, resolve }); });
          },
        });
        await clearPendingPdf();
        formData.append('documentId', processed.documentId);
        formData.append('ocrUsed', String(processed.ocrPages > 0));
        setPdfProgress(null);
      } else if (pdfFile) {
        formData.append('file', pdfFile);
      }
      if (focusTopics.trim()) formData.append('focusTopics', focusTopics.trim());
      formData.append('questionCount', String(questionCount));
      formData.append('difficulty', difficulty);
      formData.append('examBoard', examBoard);
      formData.append('answerFormat', answerFormat);
      formData.append('examMode', String(examMode));
      formData.append('timeLimitMinutes', String(timeLimitMinutes));
      formData.append('pauseAllowed', String(pauseAllowed));
      formData.append('assessmentKind', assessmentKind);
      if (examNoticeId) formData.append('examNoticeId', examNoticeId);

      setGenerationProgress({
        phase: 'retrieving', completed: 0, total: questionCount, failed: 0, attempt: 1,
        message: `Preparando fontes específicas para ${questionCount} questões...`,
      });
      const response = await fetch('/api/gerador', {
        method: 'POST',
        headers: { Accept: 'application/x-ndjson' },
        body: formData,
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Não foi possível iniciar a geração.');
      }
      const data = await readGenerationStream(response, setGenerationProgress);
      toast.success('Simulado criado com sucesso!');
      router.push(`/dashboard/simulado/${data.quizId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao gerar simulado.');
      setIsGenerating(false);
    } finally {
      setPdfProgress(null);
      setGenerationProgress(null);
    }
  };

  return (
    <DashboardShell>
      <div className="brand-study work-page work-generator mx-auto max-w-6xl p-4 pb-10 sm:p-6 lg:p-7">
        <button onClick={() => router.push('/dashboard')} className="inline-flex items-center gap-2 text-sm brand-muted hover:text-[var(--av-blue)] mb-5"><ArrowLeft className="w-4 h-4" /> Voltar para o dashboard</button>
        <header className="work-section-banner flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div><p className="brand-kicker">Novo simulado</p><h1 className="brand-section-title !text-[clamp(1.9rem,4vw,2.8rem)]">Criar novo simulado</h1><p className="brand-muted mt-1">Envie seu material em PDF e informe os tópicos que deseja focar.</p></div>
          <div className="flex flex-wrap gap-2"><span className={`px-3 py-2 rounded-xl text-xs font-bold ${aiAvailable ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{aiAvailable === null ? 'Verificando IA...' : aiAvailable ? 'IA disponível' : 'IA não configurada'}</span><span className="px-3 py-2 rounded-xl bg-blue-50 text-[var(--av-blue)] text-xs font-bold">{unlimited ? 'Gerações ilimitadas' : `${remaining ?? '—'} gerações neste mês`}</span></div>
        </header>

        <div className="work-generator-layout mt-7"><nav className="work-index" aria-label="Etapas do simulado"><p>Montar simulado</p><a href="#etapa-1">Material de estudo</a><a href="#etapa-2">Configuração</a><a href="#etapa-3">Revisão e geração</a></nav><div className="brand-card overflow-hidden !p-0">
          <Step number={1} title="Escolher material" description="Reutilize um PDF da biblioteca ou envie um novo arquivo de até 20 MB.">
            {materialError && <div role="alert" className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-black">Biblioteca temporariamente indisponível</p><p className="mt-1">{materialError} Você ainda pode enviar um PDF novo abaixo.</p></div>}
            {materials.length > 0 && <div className="mb-5"><div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-sm font-black text-[var(--av-ink)]">Da sua biblioteca</p><p className="text-xs brand-muted">{access.maxMaterialsPerQuiz > 1 ? `Selecione até ${access.maxMaterialsPerQuiz} materiais e ajuste a distribuição das questões.` : 'O plano Grátis permite um material por simulado.'}</p></div><a href="/dashboard/materiais" className="text-xs font-black text-[var(--av-blue)]">Gerenciar materiais</a></div><div className="grid gap-3 sm:grid-cols-2">{materials.slice(0, 10).map((material) => { const selected = selectedMaterialIds.includes(material.id); const requiresProOcr = material.ocrPages > 0 && !access.ocr; return <button key={material.id} type="button" onClick={() => { if (requiresProOcr) return toast.error('Materiais processados com OCR estão disponíveis no plano Pro.'); if (!selected && selectedMaterialIds.length >= access.maxMaterialsPerQuiz) return toast.error(access.maxMaterialsPerQuiz === 1 ? 'O plano Grátis permite um material por simulado.' : `Selecione no máximo ${access.maxMaterialsPerQuiz} materiais.`); setSelectedMaterialIds((current) => selected ? current.filter((id) => id !== material.id) : [...current, material.id]); setPdfFile(null); }} className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${requiresProOcr ? 'cursor-not-allowed border-[var(--av-line)] bg-slate-50 opacity-60' : selected ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-100' : 'border-[var(--av-line)] hover:border-blue-300'}`}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[var(--av-blue)]"><LibraryBig className="h-5 w-5" /></span><span className="min-w-0"><strong className="block truncate text-sm">{material.fileName}</strong><span className="text-xs brand-muted">{material.totalPages} páginas{requiresProOcr ? ' · OCR Pro' : ''}</span></span>{selected && <Check className="ml-auto h-5 w-5 shrink-0 text-[var(--av-blue)]" />}</button> })}</div>{selectedMaterialIds.length > 0 && <p className="mt-3 text-sm font-black text-[var(--av-blue)]">{selectedMaterialIds.length} material(is) selecionado(s)</p>}<div className="my-5 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />ou envie um novo<span className="h-px flex-1 bg-slate-200" /></div></div>}
            {selectedMaterialIds.length > 1 && <div className="mb-5 rounded-2xl border border-[var(--av-line)] bg-[var(--av-soft)] p-4"><p className="text-sm font-black text-[var(--av-ink)]">Distribuição das questões</p><p className="mt-1 text-xs brand-muted">Aumente o peso dos materiais que devem receber mais questões.</p><div className="mt-4 space-y-3">{selectedMaterialIds.map((id, index) => { const material = materials.find((item) => item.id === id); return <label key={id} className="grid grid-cols-[minmax(0,1fr)_3.6rem_3.6rem] sm:grid-cols-[minmax(0,1fr)_90px_90px] items-center gap-3 text-sm"><span className="truncate font-bold">{material?.fileName}</span><input type="number" min={1} max={100} value={materialWeights[id] || 1} onChange={(event) => setMaterialWeights((current) => ({ ...current, [id]: Math.max(1, Math.min(100, Number(event.target.value) || 1)) }))} className="rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] px-3 py-2" aria-label={`Peso de ${material?.fileName}`} /><span className="text-right text-xs font-black text-[var(--av-blue)]">≈ {materialAllocations[index]} questões</span></label> })}</div></div>}
            <div {...getRootProps()} className={`dropzone cursor-pointer !rounded-xl !border-[var(--av-line)] !bg-[var(--av-paper)] hover:!border-[var(--av-blue)] ${isDragActive ? 'active' : ''}`}>
              <input {...getInputProps()} aria-label="Selecionar arquivo PDF" />
              {pdfFile ? <div className="flex items-center gap-4 text-left"><span className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center"><FileText className="w-7 h-7" /></span><div className="flex-1 min-w-0"><p className="font-black truncate">{pdfFile.name}</p><p className="text-sm brand-muted">{(pdfFile.size / 1024 / 1024).toFixed(2)} MB • PDF pronto para processar</p></div><button type="button" onClick={(event) => { event.stopPropagation(); setPdfFile(null); }} className="p-2 rounded-lg hover:bg-red-50 brand-muted hover:text-red-600" aria-label="Remover arquivo"><X className="w-5 h-5" /></button></div> : <div><UploadCloud className="w-12 h-12 text-[var(--av-blue)] mx-auto" /><p className="font-black text-lg mt-3">Arraste e solte seu PDF aqui</p><p className="text-sm brand-muted mt-1">ou clique para selecionar</p><p className="text-xs brand-muted mt-4">Apenas PDF • tamanho máximo de 20 MB</p></div>}
            </div>
            {access.ocr && <div className="mt-4 rounded-2xl border border-[var(--av-line)] bg-[var(--av-soft)] p-4"><p className="text-sm font-black text-[var(--av-ink)]">Configuração de OCR Pro</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm font-bold">Idioma principal<select value={ocrLanguage} onChange={(event) => setOcrLanguage(event.target.value as OcrLanguage)} className="mt-2 w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-3"><option value="por">Português</option><option value="eng">Inglês</option><option value="spa">Espanhol</option><option value="fra">Francês</option></select></label><label className="flex items-center gap-3 self-end rounded-xl bg-[var(--av-surface)] p-3 text-sm font-bold"><input type="checkbox" checked={reviewOcrText} onChange={(event) => setReviewOcrText(event.target.checked)} /> Revisar o texto reconhecido página por página</label></div><p className="mt-3 text-xs brand-muted">Páginas sem texto ou parcialmente digitalizadas são detectadas automaticamente. O limite padrão é de 40 páginas OCR por material.</p></div>}
          </Step>

          <Step number={2} title="Tópicos de foco (opcional)" description="Informe os assuntos que você quer que o simulado priorize.">
            <label className="sr-only" htmlFor="focusTopics">Tópicos de foco</label>
            <textarea id="focusTopics" value={focusTopics} onChange={(event) => setFocusTopics(event.target.value.slice(0, 500))} rows={3} placeholder="Ex.: Princípios fundamentais, direitos e garantias, controle de constitucionalidade..." className="w-full border border-[var(--av-line)] rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none" />
            <div className="flex justify-between mt-2 text-xs brand-muted"><span>Separe os temas por vírgulas</span><span>{focusTopics.length}/500</span></div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-[var(--av-ink)]">Quantidade de questões<select value={questionCount} onChange={(event) => setQuestionCount(Number(event.target.value))} className="mt-2 w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-3 font-medium"><option value={10}>10 questões</option><option value={20}>20 questões</option>{access.maxQuestionsPerQuiz >= 30 && <option value={30}>30 questões</option>}{access.maxQuestionsPerQuiz >= 40 && <option value={40}>40 questões</option>}{access.maxQuestionsPerQuiz >= 50 && <option value={50}>50 questões</option>}</select><span className="mt-2 block text-xs font-medium brand-muted">Plano {access.planCode === 'PRO' ? 'Pro' : 'Grátis'}: até {access.maxQuestionsPerQuiz} questões por simulado.</span></label>
              <label className="text-sm font-bold text-[var(--av-ink)]">Dificuldade<select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)} className="mt-2 w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-3 font-medium"><option>Fácil</option><option>Médio</option><option>Avançado</option><option>Misto</option></select></label>
            </div>
            <div className="mt-6 rounded-2xl border border-[var(--av-line)] bg-[var(--av-soft)] p-5">
              <div className="flex items-center justify-between gap-3"><div><p className="font-black text-[var(--av-ink)]">Formato da prova {assessmentKind === 'DIAGNOSTIC' && '· diagnóstico'}</p><p className="text-xs brand-muted">O estilo altera o prompt e as regras de resolução, sem fazer uma chamada adicional à IA.</p></div>{!access.examBoardModes && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-900">Pro</span>}</div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-bold">Banca<select value={examBoard} disabled={!access.examBoardModes} onChange={(event) => { const board = event.target.value as typeof examBoard; setExamBoard(board); if (board === 'CEBRASPE') setAnswerFormat('TRUE_FALSE'); }} className="mt-2 w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-3 disabled:opacity-60"><option value="GENERIC">Formato geral</option><option value="CEBRASPE">Cebraspe/Cespe</option><option value="FGV">FGV</option><option value="FCC">FCC</option><option value="VUNESP">Vunesp</option><option value="AOCP">Instituto AOCP</option></select></label>
                <label className="text-sm font-bold">Tipo de resposta<select value={answerFormat} disabled={!access.examBoardModes} onChange={(event) => setAnswerFormat(event.target.value as typeof answerFormat)} className="mt-2 w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-3 disabled:opacity-60"><option value="FOUR_OPTIONS">4 alternativas</option><option value="FIVE_OPTIONS">5 alternativas</option><option value="TRUE_FALSE">Certo ou errado</option></select></label>
                <label className="text-sm font-bold">Tempo total em minutos<input type="number" min={0} max={600} value={timeLimitMinutes} disabled={!access.examBoardModes} onChange={(event) => setTimeLimitMinutes(Math.max(0, Math.min(600, Number(event.target.value) || 0)))} className="mt-2 w-full rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] px-4 py-3 disabled:opacity-60" /><span className="mt-1 block text-xs font-medium brand-muted">Use 0 para deixar sem limite.</span></label>
                <div className="space-y-2 self-end"><label className="flex items-center gap-3 rounded-xl bg-[var(--av-surface)] p-3 text-sm font-bold"><input type="checkbox" checked={examMode} disabled={!access.examBoardModes} onChange={(event) => setExamMode(event.target.checked)} /> Modo prova: corrigir somente ao final</label><label className="flex items-center gap-3 rounded-xl bg-[var(--av-surface)] p-3 text-sm font-bold"><input type="checkbox" checked={pauseAllowed} disabled={!access.examBoardModes} onChange={(event) => setPauseAllowed(event.target.checked)} /> Permitir pausa</label></div>
              </div>
            </div>
          </Step>

          <Step number={3} title="Confirmar e gerar" description="Seu simulado será criado com estas características.">
            <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-[var(--av-soft)] p-4 sm:p-5">{[`${questionCount} questões`,answerFormat === 'TRUE_FALSE' ? 'Certo ou errado' : `${answerFormat === 'FIVE_OPTIONS' ? 5 : 4} alternativas por questão`,examBoard === 'GENERIC' ? 'Formato geral' : `Estilo ${examBoard}`,examMode ? 'Correção somente ao final' : 'Correção imediata',timeLimitMinutes ? `${timeLimitMinutes} minutos de prova` : 'Sem limite de tempo',`Dificuldade: ${difficulty}`,selectedMaterialIds.length ? `${selectedMaterialIds.length} material(is) da biblioteca` : 'Novo PDF salvo na biblioteca'].map((item) => <div key={item} className="flex items-center gap-2 text-sm font-semibold"><span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><Check className="w-3.5 h-3.5" /></span>{item}</div>)}</div>
          </Step>

          <div className="px-4 py-5 sm:px-6 sm:py-6 bg-[var(--av-soft)] border-t border-[var(--av-line)]">
            {isGenerating ? <div className="rounded-2xl avanco-navy text-white p-6"><div className="flex items-center gap-4"><span className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center"><BrainCircuit className="w-6 h-6 text-[#ffc400] animate-pulse" /></span><div className="flex-1"><p className="font-black">{pdfProgress?.message || generationProgress?.message || 'Iniciando processamento...'}</p><div className="h-2 bg-white/10 rounded-full mt-3 overflow-hidden"><div className="h-full bg-[#ffc400] transition-all duration-500" style={{ width: `${pdfProgress?.totalPages ? (pdfProgress.currentPage / pdfProgress.totalPages) * 100 : generationProgress ? (generationProgress.completed / generationProgress.total) * 100 : 0}%` }} /></div>{pdfProgress?.totalPages ? <p className="mt-2 text-xs text-blue-100">{pdfProgress.currentPage} de {pdfProgress.totalPages} páginas • lote {pdfProgress.currentBatch} de {pdfProgress.totalBatches}{pdfProgress.ocrConfidence !== undefined ? ` • confiança OCR ${pdfProgress.ocrConfidence}%` : ''}</p> : generationProgress ? <p className="mt-2 text-xs text-blue-100">{generationProgress.completed} de {generationProgress.total} questões concluídas{generationProgress.attempt > 1 ? ` • tentativa ${generationProgress.attempt}` : ''}{generationProgress.failed > 0 ? ` • ${generationProgress.failed} aguardando nova tentativa` : ''}</p> : null}</div><Loader2 className="w-6 h-6 animate-spin" /></div><p className="text-xs text-blue-100 mt-4">O progresso fica salvo por lote. Se a página for fechada, o mesmo PDF poderá continuar de onde parou.</p></div> : <><button onClick={generateQuiz} disabled={(!pdfFile && !selectedMaterialIds.length) || remaining === 0 || aiAvailable !== true} className="brand-cta w-full gap-3 !py-4"><Sparkles className="w-5 h-5" /> Gerar Simulado</button>{aiAvailable === false && <p className="text-sm text-amber-900 text-center mt-3">Configure a chave da OpenRouter para habilitar a geração.</p>}{batchProcessingAvailable && <p className="text-xs text-emerald-800 text-center mt-3">PDFs processados ficam na biblioteca e podem ser reutilizados sem novo envio.</p>}</>}
          </div>
        </div>
      </div>
      </div>
      {ocrReview && <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 p-4"><div className="brand-card mx-auto my-8 max-w-3xl"><p className="text-xs font-black uppercase tracking-wider text-[var(--av-blue)]">Revisão do OCR · página {ocrReview.pageNumber}</p><h2 className="mt-2 text-2xl font-black">Confira o texto reconhecido</h2><p className={`mt-2 text-sm font-bold ${ocrReview.confidence >= 80 ? 'text-emerald-700' : ocrReview.confidence >= 60 ? 'text-amber-700' : 'text-rose-700'}`}>Confiança: {ocrReview.confidence}% · página {ocrReview.reason === 'partial' ? 'parcialmente digitalizada' : 'digitalizada'}</p><textarea value={ocrReviewText} onChange={(event) => setOcrReviewText(event.target.value)} rows={18} className="mt-5 w-full rounded-xl border border-[var(--av-line)] p-4 font-mono text-sm" /><div className="mt-4 flex flex-wrap justify-end gap-3"><button onClick={() => { ocrReview.resolve({ text: ocrReview.text, reviewed: false }); setOcrReview(null) }} className="brand-cta brand-secondary">Manter original</button><button onClick={() => { ocrReview.resolve({ text: ocrReviewText, reviewed: true }); setOcrReview(null) }} className="brand-cta">Usar texto revisado</button></div></div></div>}
    </DashboardShell>
  );
}

function Step({ number, title, description, children }: { number: number; title: string; description: string; children: React.ReactNode }) {
  return <section id={`etapa-${number}`} className="scroll-mt-5 p-4 sm:p-7 border-b border-[var(--av-line)]"><div className="flex gap-3 sm:gap-4"><span className="shrink-0 w-9 h-9 rounded-md bg-[var(--av-emphasis)] text-[#14223a] flex items-center justify-center font-black">{number}</span><div className="flex-1 min-w-0"><h2 className="font-black text-lg">{title}</h2><p className="text-sm brand-muted mt-0.5 mb-5">{description}</p>{children}</div></div></section>;
}
