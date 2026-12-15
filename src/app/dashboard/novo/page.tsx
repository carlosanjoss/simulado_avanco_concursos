'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDropzone } from 'react-dropzone';
import { ArrowLeft, Check, FileText, LibraryBig, Loader2, UploadCloud, X } from 'lucide-react';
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
  const [generationError, setGenerationError] = useState<string | null>(null);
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
  const ocrDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ocrDialog.current;
    if (ocrReview && dialog && !dialog.open) dialog.showModal();
  }, [ocrReview]);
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

  const { getRootProps, getInputProps, isDragActive, open: openFilePicker } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxSize: 20 * 1024 * 1024,
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });
  const materialAllocations = allocateQuestions(questionCount, selectedMaterialIds, materialWeights);

  const generateQuiz = async () => {
    const selectedMaterials = materials.filter((item) => selectedMaterialIds.includes(item.id));
    if (!pdfFile && !selectedMaterials.length) return toast.error('Selecione ao menos um material ou envie um PDF antes de continuar.');
    if (remaining === 0) return toast.error('Você atingiu seu limite de gerações deste mês.');

    setGenerationError(null);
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
      setGenerationError(error instanceof Error ? error.message : 'Erro ao gerar simulado.');
      setIsGenerating(false);
    } finally {
      setPdfProgress(null);
      setGenerationProgress(null);
    }
  };

  const generationTotal = pdfProgress?.totalPages || generationProgress?.total || 0;
  const generationCompleted = pdfProgress?.totalPages ? pdfProgress.currentPage : generationProgress?.completed || 0;
  const generationMessage = pdfProgress?.message || generationProgress?.message || 'Iniciando processamento…';

  return (
    <DashboardShell>
      <div className="brand-study work-page work-generator mx-auto max-w-6xl p-4 pb-10 sm:p-6 lg:p-7">
        <button onClick={() => router.push('/dashboard')} className="inline-flex items-center gap-2 text-sm brand-muted hover:text-[var(--av-blue)] mb-5"><ArrowLeft className="w-4 h-4" /> Voltar para o dashboard</button>
        <header className="work-section-banner flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div><p className="brand-kicker">Caderno de estudos</p><h1 className="brand-section-title !text-[clamp(1.9rem,4vw,2.8rem)]">Criar simulado</h1><p className="brand-muted mt-1">Escolha o material, defina a prova e confira a configuração antes de gerar.</p></div>
          <div className="flex flex-wrap gap-2" role="status"><span className={`px-3 py-2 rounded-xl text-xs font-bold ${aiAvailable ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{aiAvailable === null ? 'Verificando IA...' : aiAvailable ? 'IA disponível' : 'IA não configurada'}</span><span className="px-3 py-2 rounded-xl bg-[var(--av-soft)] text-[var(--av-blue)] text-xs font-bold">{unlimited ? 'Gerações ilimitadas' : remaining == null ? 'Consultando limite mensal...' : `${remaining ?? '—'} ${remaining === 1 ? 'geração disponível' : 'gerações disponíveis'} neste mês`}</span></div>
        </header>

        <div className="work-generator-layout mt-7"><nav className="work-index work-generator-index" aria-label="Etapas do simulado"><p>Etapas</p><ol><li><a href="#etapa-1">Material de estudo</a></li><li><a href="#etapa-2">Configuração</a></li><li><a href="#etapa-3">Revisão e geração</a></li></ol></nav><div className="brand-card overflow-hidden !p-0">
          <Step number={1} title="Escolher material" description="Reutilize um PDF da biblioteca ou envie um novo arquivo de até 20 MB.">
            {materialError && <div role="alert" className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-black">Biblioteca temporariamente indisponível</p><p className="mt-1">{materialError} Você ainda pode enviar um PDF novo abaixo.</p></div>}
            {materials.length > 0 && <div className="mb-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-black text-[var(--av-ink)]">Da sua biblioteca</p><p className="text-xs brand-muted">{access.maxMaterialsPerQuiz > 1 ? `Selecione até ${access.maxMaterialsPerQuiz} materiais e ajuste a distribuição das questões.` : 'O plano Grátis permite um material por simulado.'}</p></div><a href="/dashboard/materiais" className="text-xs font-black text-[var(--av-blue)]">Gerenciar materiais</a></div><div className="grid gap-3 sm:grid-cols-2">{materials.slice(0, 10).map((material) => { const selected = selectedMaterialIds.includes(material.id); const requiresProOcr = material.ocrPages > 0 && !access.ocr; return <button key={material.id} type="button" aria-pressed={selected} onClick={() => { if (requiresProOcr) return toast.error('Materiais processados com OCR estão disponíveis no plano Pro.'); if (!selected && selectedMaterialIds.length >= access.maxMaterialsPerQuiz) return toast.error(access.maxMaterialsPerQuiz === 1 ? 'O plano Grátis permite um material por simulado.' : `Selecione no máximo ${access.maxMaterialsPerQuiz} materiais.`); setSelectedMaterialIds((current) => selected ? current.filter((id) => id !== material.id) : [...current, material.id]); setPdfFile(null); }} className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${requiresProOcr ? 'cursor-not-allowed border-[var(--av-line)] bg-[var(--av-paper)] text-[var(--av-muted)]' : selected ? 'border-blue-600 bg-[var(--av-soft)] ring-2 ring-blue-100' : 'border-[var(--av-line)] hover:border-blue-300'}`}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--av-soft)] text-[var(--av-blue)]"><LibraryBig className="h-5 w-5" /></span><span className="min-w-0"><strong className="block break-all text-sm">{material.fileName}</strong><span className="text-xs brand-muted">{material.totalPages} páginas{requiresProOcr ? ' · OCR Pro' : ''}</span></span>{selected && <Check className="ml-auto h-5 w-5 shrink-0 text-[var(--av-blue)]" />}</button> })}</div>{selectedMaterialIds.length > 0 && <p className="mt-3 text-sm font-black text-[var(--av-blue)]">{selectedMaterialIds.length} {selectedMaterialIds.length === 1 ? 'material selecionado' : 'materiais selecionados'}</p>}<div className="my-5 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-[var(--av-muted)]"><span className="h-px flex-1 bg-slate-200" />ou envie um novo<span className="h-px flex-1 bg-slate-200" /></div></div>}
            {selectedMaterialIds.length > 1 && <div className="mb-5 rounded-2xl border border-[var(--av-line)] bg-[var(--av-soft)] p-4"><p className="text-sm font-black text-[var(--av-ink)]">Distribuição das questões</p><p className="mt-1 text-xs brand-muted">Aumente o peso dos materiais que devem receber mais questões.</p><div className="mt-4 space-y-3">{selectedMaterialIds.map((id, index) => { const material = materials.find((item) => item.id === id); return <label key={id} className="grid grid-cols-[minmax(0,1fr)_3.6rem_3.6rem] sm:grid-cols-[minmax(0,1fr)_90px_90px] items-center gap-3 text-sm"><span className="truncate font-bold">{material?.fileName}</span><input type="number" min={1} max={100} value={materialWeights[id] || 1} onChange={(event) => setMaterialWeights((current) => ({ ...current, [id]: Math.max(1, Math.min(100, Number(event.target.value) || 1)) }))} className="w-full min-w-0 rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] px-2 py-2" aria-label={`Peso de ${material?.fileName}`} /><span className="text-right text-xs font-black text-[var(--av-blue)]">≈ {materialAllocations[index]} questões</span></label> })}</div></div>}
            <div {...getRootProps()} className={`rounded-lg border border-dashed px-4 py-5 ${isDragActive ? 'border-blue-700 bg-[var(--av-soft)]' : 'border-[var(--av-control)] bg-[var(--av-paper)]'}`}>
              <input {...getInputProps()} aria-label="Selecionar arquivo PDF" />
              {pdfFile ? <div className="flex min-w-0 items-start gap-3 text-left">
                <FileText className="mt-1 h-5 w-5 shrink-0 text-[var(--av-blue)]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p data-filename className="min-w-0 font-semibold">{pdfFile.name}</p>
                  <p className="brand-muted text-sm">{(pdfFile.size / 1024 / 1024).toFixed(2)} MB · PDF selecionado</p>
                  <button type="button" onClick={openFilePicker} className="mt-2 min-h-10 text-sm font-semibold text-[var(--av-blue)] underline">Trocar arquivo</button>
                </div>
                <button type="button" onClick={() => setPdfFile(null)} className="rounded-lg p-2 text-[var(--av-muted)] hover:bg-red-50 hover:text-red-700" aria-label="Remover arquivo"><X className="h-5 w-5" aria-hidden="true" /></button>
              </div> : <div className="flex flex-wrap items-center justify-between gap-4">
                <div><p className="font-semibold">{isDragActive ? 'Solte o PDF aqui' : 'Arraste um PDF para cá'}</p><p className="brand-muted mt-1 text-sm">Somente PDF, até 20 MB.</p></div>
                <button type="button" onClick={openFilePicker} className="brand-cta brand-secondary gap-2"><UploadCloud className="h-4 w-4" aria-hidden="true" />Selecionar PDF</button>
              </div>}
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
              <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-black text-[var(--av-ink)]">Formato da prova {assessmentKind === 'DIAGNOSTIC' && '· diagnóstico'}</p><p className="text-xs brand-muted">Escolha o estilo das questões e como a prova será corrigida.</p></div>{!access.examBoardModes && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-900">Pro</span>}</div>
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
            {generationError && <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900">{generationError}</p>}
            {isGenerating ? <div className="rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] p-4 sm:p-5">
              <p role="status" className="flex items-center gap-2 font-semibold"><Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />{generationMessage}</p>
              <progress aria-label={pdfProgress?.totalPages ? 'Páginas processadas' : 'Questões geradas'} value={generationTotal ? generationCompleted : undefined} max={generationTotal || 1} className="mt-3 h-2 w-full accent-blue-800" />
              {pdfProgress?.totalPages ? <p className="brand-muted mt-2 text-xs">{pdfProgress.currentPage} de {pdfProgress.totalPages} páginas · lote {pdfProgress.currentBatch} de {pdfProgress.totalBatches}{pdfProgress.ocrConfidence !== undefined ? ` · confiança OCR ${pdfProgress.ocrConfidence}%` : ''}</p> : generationProgress ? <p className="brand-muted mt-2 text-xs">{generationProgress.completed} de {generationProgress.total} questões concluídas{generationProgress.attempt > 1 ? ` · tentativa ${generationProgress.attempt}` : ''}{generationProgress.failed > 0 ? ` · ${generationProgress.failed} aguardando nova tentativa` : ''}</p> : null}
              <p className="brand-muted mt-4 text-sm">Se fechar a página durante o processamento do PDF, você pode selecionar o mesmo arquivo para retomar do último lote salvo.</p>
            </div> : <><button onClick={generateQuiz} disabled={(!pdfFile && !selectedMaterialIds.length) || remaining === 0 || aiAvailable !== true} className="brand-cta w-full !py-4">Gerar simulado</button>{remaining === 0 && <p className="mt-3 text-center text-sm text-amber-900">Você atingiu o limite de gerações deste mês.</p>}{aiAvailable === false && <p className="mt-3 text-center text-sm text-amber-900">A geração está indisponível: a chave da OpenRouter ainda não foi configurada.</p>}{batchProcessingAvailable && <p className="brand-muted mt-3 text-center text-xs">PDFs processados ficam na biblioteca e podem ser reutilizados sem novo envio.</p>}</>}
          </div>
        </div>
      </div>
      </div>
      {ocrReview && <dialog ref={ocrDialog} aria-labelledby="ocr-dialog-title" aria-describedby="ocr-dialog-description" onCancel={(event) => event.preventDefault()} className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] p-4 text-[var(--av-ink)] backdrop:bg-slate-950/60 sm:p-6">
        <p className="brand-kicker">Revisão do OCR · página {ocrReview.pageNumber}</p>
        <h2 id="ocr-dialog-title" className="mt-2 text-2xl font-semibold">Confira o texto reconhecido</h2>
        <p id="ocr-dialog-description" className="brand-muted mt-2 text-sm">Confiança: {ocrReview.confidence}% · página {ocrReview.reason === 'partial' ? 'parcialmente digitalizada' : 'digitalizada'}</p>
        <label htmlFor="ocr-review-text" className="mt-5 block text-sm font-semibold">Texto reconhecido</label>
        <textarea id="ocr-review-text" value={ocrReviewText} onChange={(event) => setOcrReviewText(event.target.value)} rows={12} className="mt-2 w-full rounded-lg border border-[var(--av-line)] bg-[var(--av-paper)] p-4 font-mono text-sm" />
        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={() => { ocrDialog.current?.close(); ocrReview.resolve({ text: ocrReview.text, reviewed: false }); setOcrReview(null) }} className="brand-cta brand-secondary">Manter original</button>
          <button type="button" onClick={() => { ocrDialog.current?.close(); ocrReview.resolve({ text: ocrReviewText, reviewed: true }); setOcrReview(null) }} className="brand-cta">Usar texto revisado</button>
        </div>
      </dialog>}
    </DashboardShell>
  );
}

function Step({ number, title, description, children }: { number: number; title: string; description: string; children: React.ReactNode }) {
  return <section id={`etapa-${number}`} className="scroll-mt-20 p-4 sm:p-7 border-b border-[var(--av-line)]"><div className="flex gap-3 sm:gap-4"><span className="shrink-0 w-9 h-9 rounded-md border border-[var(--av-line)] bg-[var(--av-soft)] text-[var(--av-ink)] flex items-center justify-center font-black">{number}</span><div className="flex-1 min-w-0"><h2 className="font-black text-lg">{title}</h2><p className="text-sm brand-muted mt-0.5 mb-5">{description}</p>{children}</div></div></section>;
}
