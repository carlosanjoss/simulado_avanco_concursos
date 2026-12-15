'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Award, Bookmark, BookOpenCheck, Check, CheckCircle2, ChevronDown, Clock3, FileText, Loader2, MessageSquareWarning, Pause, Play, RefreshCw, Save, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import DashboardShell from '@/components/dashboard/DashboardShell';
import { PerformanceBreakdown } from '@/components/quiz/PerformanceBreakdown';
import type { PublicQuestion, QuestionEvaluation } from '@/types/quiz';

interface Simulado {
  id: string;
  titulo: string;
  totalQuestoes: number;
  temasFoco: string | null;
  pdfNome: string;
  questoesJson: PublicQuestion[];
  createdAt: string;
  assessmentKind: string;
  examBoard: string;
  examMode: boolean;
  scoringMode: string;
  timeLimitMinutes: number | null;
  pauseAllowed: boolean;
  feedbackMode: string;
}

export default function SimuladoClient({ simulado, forceRetake = false }: { simulado: Simulado; forceRetake?: boolean }) {
  const questions = simulado.questoesJson;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [confirmedAnswers, setConfirmedAnswers] = useState<Record<number, string>>({});
  const [evaluations, setEvaluations] = useState<Record<number, QuestionEvaluation>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [finished, setFinished] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewPage, setReviewPage] = useState(1);
  const [saveFailed, setSaveFailed] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<string>();
  const [restoringFailed, setRestoringFailed] = useState(false);
  const writeQueue = useRef(Promise.resolve());
  const finishing = useRef(false);
  const attemptId = useRef<string | undefined>(undefined);
  const confirming = useRef(false);
  const autoFinishAttempted = useRef(false);
  const [finalizationFailed, setFinalizationFailed] = useState(false);
  const positionVersion = useRef(0);
  const positionKey = 'avanco:quiz-position:' + simulado.id;
  const lastRequestedIndex = useRef(0);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [resultScore, setResultScore] = useState<number | null>(null);
  const [resultPercentage, setResultPercentage] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMessage, setReportMessage] = useState('');
  const [reporting, setReporting] = useState(false);
  const [markedQuestions, setMarkedQuestions] = useState<number[]>([]);
  const [paused, setPaused] = useState(false);
  const startedAt = useRef(Date.now());
  const pausedAt = useRef<number | null>(null);

  const snapshot = useMemo(() => JSON.stringify({
    currentIndex, respostas: confirmedAnswers, selectedAnswers, markedQuestions,
  }), [currentIndex, confirmedAnswers, selectedAnswers, markedQuestions]);
  const hasPendingSave = savedSnapshot !== snapshot;

  const moveToQuestion = (index: number) => {
    if (saving || index < 0 || index >= questions.length || index === currentIndex || finishing.current) return;
    positionVersion.current += 1;
    try { window.sessionStorage.setItem(positionKey, String(index)); } catch { /* Server save still runs. */ }
    setCurrentIndex(index);
  };

  const question = questions[currentIndex];
  const confirmed = confirmedAnswers[question?.id] !== undefined;
  const score = useMemo(() => Object.values(evaluations).filter((evaluation) => evaluation.correct === true).length, [evaluations]);
  const objectiveCount = useMemo(() => questions.filter((item) => item.tipo !== 'discursiva').length, [questions]);
  const answeredCount = Object.keys(confirmedAnswers).length;
  const progress = questions.length ? (answeredCount / questions.length) * 100 : 0;
  const reviewPageSize = 5;
  const reviewPageCount = Math.max(1, Math.ceil(questions.length / reviewPageSize));
  const visibleReviewQuestions = questions.slice((reviewPage - 1) * reviewPageSize, reviewPage * reviewPageSize);

  useEffect(() => {
    if (forceRetake) {
      setLoading(false);
      return;
    }
    fetch(`/api/tentativa?simuladoId=${simulado.id}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Falha ao recuperar progresso');
        return data;
      })
      .then((data) => {
        const progress = data.progress;
        const storedIndex = Math.min(Math.max(0, progress?.currentIndex ?? 0), Math.max(0, questions.length - 1));
        let pendingIndex: number | undefined;
        try {
          const saved = window.sessionStorage.getItem(positionKey);
          if (saved !== null && !progress?.completed) {
            const parsed = Number(saved);
            if (Number.isSafeInteger(parsed) && parsed >= 0 && parsed < questions.length) pendingIndex = parsed;
          } else if (progress?.completed) {
            window.sessionStorage.removeItem(positionKey);
          }
        } catch { /* Use the server position when storage is unavailable. */ }
        lastRequestedIndex.current = storedIndex;
        setSavedSnapshot(JSON.stringify({
          currentIndex: storedIndex, respostas: progress?.respostas || {},
          selectedAnswers: progress?.selectedAnswers || {}, markedQuestions: progress?.markedQuestions || [],
        }));
        setCurrentIndex(pendingIndex ?? storedIndex);
        if (progress) {
          if (typeof progress.tentativaId === 'string') attemptId.current = progress.tentativaId;
          const restoredElapsed = progress.elapsedSeconds || 0;
          setElapsedSeconds(restoredElapsed);
          startedAt.current = Date.now() - restoredElapsed * 1000;
          setSelectedAnswers(progress.selectedAnswers || {});
          setConfirmedAnswers(progress.respostas || {});
          setEvaluations(progress.evaluations || {});
          setMarkedQuestions(progress.markedQuestions || []);
          if (data.progress.completed) {
            setDurationSeconds(data.progress.result?.durationSeconds || 0);
            setResultScore(data.progress.result?.score ?? null);
            setResultPercentage(data.progress.result?.percentage ?? null);
            setFinished(true);
          }
        }
      })
      .catch(() => setRestoringFailed(true))
      .finally(() => setLoading(false));
  }, [forceRetake, positionKey, questions.length, simulado.id]);

  useEffect(() => {
    if (loading || finished || paused) return;
    const timer = setInterval(() => setElapsedSeconds(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [finished, loading, paused]);

  const saveProgress = useCallback((pendingSnapshot = snapshot) => {
    if (loading || finished || restoringFailed || finishing.current) return Promise.resolve(false);
    const payload = JSON.parse(pendingSnapshot);
    const version = positionVersion.current;
    const elapsed = Math.max(0, Math.floor(((pausedAt.current ?? Date.now()) - startedAt.current) / 1000));
    const write = writeQueue.current.then(async () => {
      try {
        const body = JSON.stringify({ ...payload, simuladoId: simulado.id, attemptId: attemptId.current, elapsedSeconds: elapsed, totalQuestoes: questions.length, isFinal: false });
        const response = await fetch('/api/tentativa', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
          keepalive: new TextEncoder().encode(body).length < 60_000,
        });
        if (!response.ok) throw new Error();
        const responseBody = await response.json().catch(() => null);
        if (typeof responseBody?.tentativaId === 'string') attemptId.current = responseBody.tentativaId;
        setSavedSnapshot(pendingSnapshot);
        if (forceRetake) {
          const url = new URL(window.location.href);
          if (url.searchParams.has('retake')) {
            url.searchParams.delete('retake');
            window.history.replaceState(window.history.state, '', url);
          }
        }
        setSaveFailed(false);
        if (positionVersion.current === version) {
          try {
            if (window.sessionStorage.getItem(positionKey) === String(payload.currentIndex)) window.sessionStorage.removeItem(positionKey);
          } catch { /* The server already acknowledged the update. */ }
        }
        return true;
      } catch {
        setSaveFailed(true);
        return false;
      }
    });
    writeQueue.current = write.then(() => undefined);
    return write;
  }, [finished, forceRetake, loading, positionKey, questions.length, restoringFailed, simulado.id, snapshot]);

  useEffect(() => {
    if (loading || finished || restoringFailed || saving || !hasPendingSave) return;
    if (lastRequestedIndex.current !== currentIndex) {
      lastRequestedIndex.current = currentIndex;
      void saveProgress();
      return;
    }
    const timer = setTimeout(() => { void saveProgress(); }, 500);
    return () => clearTimeout(timer);
  }, [currentIndex, finished, hasPendingSave, loading, restoringFailed, saveProgress, saving]);

  const confirmAnswer = async () => {
    const answer = selectedAnswers[question.id]?.trim();
    if (!answer || saving || confirming.current || finishing.current) return;
    confirming.current = true;
    if (simulado.feedbackMode === 'DEFERRED') {
      setSaving(true);
      try {
        const nextAnswers = { ...confirmedAnswers, [question.id]: answer };
        const nextIndex = Math.min(currentIndex + 1, questions.length - 1);
        const saved = await saveProgress(JSON.stringify({ currentIndex: nextIndex, respostas: nextAnswers, selectedAnswers, markedQuestions }));
        if (saved) {
          lastRequestedIndex.current = nextIndex;
          setConfirmedAnswers(nextAnswers);
          setCurrentIndex(nextIndex);
        }
      } finally {
        confirming.current = false;
        setSaving(false);
      }
      return;
    }
    setSaving(true);
    try {
      await writeQueue.current;
      const response = await fetch('/api/resposta', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ simuladoId: simulado.id, questionId: question.id, answer }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao corrigir resposta');
      if (typeof data.tentativaId === 'string') attemptId.current = data.tentativaId;
      setConfirmedAnswers((current) => ({ ...current, [question.id]: answer }));
      setEvaluations((current) => ({ ...current, [question.id]: data.evaluation }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível corrigir a resposta.');
    } finally {
      confirming.current = false;
      setSaving(false);
    }
  };

  const finishQuiz = useCallback(async () => {
    if (finishing.current || confirming.current || loading || restoringFailed || !questions.length) return;
    setFinalizationFailed(false);
    finishing.current = true;
    setSaving(true);
    try {
      await writeQueue.current;
      const response = await fetch('/api/tentativa', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          simuladoId: simulado.id,
          attemptId: attemptId.current,
          respostas: confirmedAnswers,
          selectedAnswers,
          elapsedSeconds,
          totalQuestoes: questions.length,
          markedQuestions,
          isFinal: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao finalizar');
      setDurationSeconds(data.durationSeconds || elapsedSeconds);
      setResultScore(data.pontuacao ?? null);
      setResultPercentage(data.percentual ?? null);
      if (data.evaluations) setEvaluations(data.evaluations);
      try { window.sessionStorage.removeItem(positionKey); } catch { /* Result is already persisted. */ }
      setFinished(true);
      toast.success('Simulado concluído!');
    } catch (error) {
      finishing.current = false;
      setFinalizationFailed(true);
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o resultado.');
    } finally {
      setSaving(false);
    }
  }, [confirmedAnswers, elapsedSeconds, loading, markedQuestions, positionKey, questions.length, restoringFailed, selectedAnswers, simulado.id]);

  const togglePause = () => {
    if (saving || finishing.current || !simulado.pauseAllowed) return;
    if (paused) {
      if (pausedAt.current) startedAt.current += Date.now() - pausedAt.current;
      pausedAt.current = null;
      setPaused(false);
    } else {
      pausedAt.current = Date.now();
      setPaused(true);
      saveProgress();
    }
  };

  useEffect(() => {
    if (!finished && !loading && !restoringFailed && !saving && !confirming.current && !autoFinishAttempted.current && questions.length && simulado.timeLimitMinutes && elapsedSeconds >= simulado.timeLimitMinutes * 60) {
      autoFinishAttempted.current = true;
      void finishQuiz();
    }
  }, [elapsedSeconds, finishQuiz, finished, loading, questions.length, restoringFailed, saving, simulado.timeLimitMinutes]);

  const reportQuestion = async () => {
    if (reportMessage.trim().length < 3) return toast.error('Descreva o problema com a questão.');
    setReporting(true);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ simuladoId: simulado.id, questaoId: question.id, type: 'other', message: reportMessage.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao enviar feedback');
      setReportOpen(false);
      setReportMessage('');
      toast.success('Feedback enviado. Obrigado!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível enviar o feedback.');
    } finally {
      setReporting(false);
    }
  };

  if (loading) return <DashboardShell focusMode><div role="status" className="flex min-h-[60vh] items-center justify-center gap-3"><Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> Recuperando simulado…</div></DashboardShell>;
  if (restoringFailed) return <DashboardShell focusMode><div role="alert" className="p-10 text-center">Não foi possível recuperar seu progresso. <button className="font-bold underline" onClick={() => window.location.reload()}>Tentar novamente</button></div></DashboardShell>;
  if (!question) return <DashboardShell focusMode><div className="p-10 text-center">Este simulado não possui questões válidas.</div></DashboardShell>;

  if (finished) {
    const percentage = resultPercentage === null ? (objectiveCount ? Math.round((score / objectiveCount) * 100) : 0) : Math.round(resultPercentage);
    const displayedScore = resultScore ?? score;
    const incorrect = objectiveCount - score;
    const minutes = Math.max(1, Math.round((durationSeconds || elapsedSeconds) / 60));
    const fallbackTheme = simulado.temasFoco?.split(',')[0]?.trim() || simulado.titulo;
    const performanceMessage = percentage >= 85 ? 'Excelente desempenho!' : percentage >= 70 ? 'Muito bom! Continue avançando.' : percentage >= 50 ? 'Bom começo. Revise os pontos de atenção.' : 'Continue revisando o material e tente novamente.';
    return (
      <DashboardShell>
        <div className="brand-study work-page work-quiz mx-auto max-w-5xl p-4 pb-10 sm:p-7">
          <section aria-labelledby="result-title" className="quiz-result-sheet bg-[var(--av-surface)] border border-[var(--av-line)] rounded-xl p-6 sm:p-10 text-left relative">
            <p className="brand-kicker"><Award className="w-5 h-5" aria-hidden="true" /> Resultado</p><h1 id="result-title" className="text-3xl sm:text-4xl font-black mt-3">Simulado concluído!</h1><p className="text-[var(--av-muted)] mt-2">{performanceMessage} Você finalizou {simulado.titulo}.</p>
            <div className="grid md:grid-cols-[300px_1fr] gap-6 mt-9 text-left">
              <div className="flex flex-col justify-center rounded-xl border border-[var(--av-line)] bg-[var(--av-paper)] p-5 sm:p-7">
                <p className="text-sm font-semibold text-[var(--av-muted)]">Pontuação</p>
                <p className="mt-2 text-5xl font-semibold tabular-nums">{percentage}%</p>
                <p className="mt-3 text-lg font-semibold">{displayedScore} de {objectiveCount}</p>
                <p className="text-sm text-[var(--av-muted)]">{simulado.scoringMode === 'NEGATIVE_ONE' ? '1 ponto perdido por erro' : 'questões objetivas'}</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">{[
                [CheckCircle2,score,'Questões corretas','bg-[var(--av-ok-bg)] text-emerald-600'],
                [XCircle,incorrect,'Questões incorretas','bg-[var(--av-danger-bg)] text-red-500'],
                [FileText,Object.keys(confirmedAnswers).length,'Questões respondidas','bg-[var(--av-warn-bg)] text-[var(--av-warn)]'],
                [Clock3,`${minutes} min`,'Tempo de resolução','bg-[var(--av-soft)] text-[var(--av-blue)]'],
              ].map(([Icon,value,label,color]) => { const I = Icon as typeof CheckCircle2; return <div key={String(label)} className="border border-[var(--av-line)] rounded-2xl p-5 flex items-center gap-4"><span className={`w-12 h-12 rounded-full flex items-center justify-center ${color}`}><I className="w-6 h-6" /></span><div><p className="text-2xl font-black">{String(value)}</p><p className="text-sm text-[var(--av-muted)]">{String(label)}</p></div></div>})}</div>
            </div>
            <div className="mt-7 flex flex-wrap gap-3"><button aria-expanded={reviewing} onClick={() => { setReviewing((value) => !value); setReviewPage(1); }} className="brand-cta">{reviewing ? 'Ocultar revisão' : 'Revisar questões'}</button><Link href={`/dashboard/simulado/${simulado.id}?retake=1`} className="px-6 py-3 rounded-xl border border-[var(--av-control)] font-bold flex items-center gap-2"><RefreshCw className="w-4 h-4" /> Refazer simulado</Link><Link href="/dashboard" className="px-6 py-3 rounded-xl border border-[var(--av-control)] font-bold">Voltar ao dashboard</Link></div>
          </section>
          {simulado.assessmentKind === 'DIAGNOSTIC' && <section className="mt-6 rounded-xl border border-blue-200 bg-[var(--av-soft)] p-6 sm:p-8"><p className="text-xs font-black uppercase tracking-[0.16em] text-[var(--av-blue)]">Diagnóstico personalizado</p><h2 className="mt-2 text-2xl font-black">Seu ponto de partida</h2><div className="mt-5 grid gap-4 sm:grid-cols-3"><div className="rounded-2xl bg-[var(--av-surface)] p-5"><p className="text-sm text-[var(--av-muted)]">Nível recomendado</p><p className="mt-1 text-xl font-black">{percentage >= 80 ? 'Avançado' : percentage >= 55 ? 'Médio' : 'Fácil'}</p></div><div className="rounded-2xl bg-[var(--av-surface)] p-5"><p className="text-sm text-[var(--av-muted)]">Carga diária inicial</p><p className="mt-1 text-xl font-black">{percentage >= 80 ? 30 : percentage >= 55 ? 45 : 60} minutos</p></div><div className="rounded-2xl bg-[var(--av-surface)] p-5"><p className="text-sm text-[var(--av-muted)]">Prioridade</p><p className="mt-1 text-xl font-black">{incorrect > Math.floor(objectiveCount / 2) ? 'Reforçar fundamentos' : incorrect ? 'Corrigir lacunas' : 'Manter domínio'}</p></div></div><p className="mt-5 text-sm text-[var(--av-muted)]">O resultado passa a compor o mapa de desempenho e influencia as próximas tarefas do plano de estudos.</p><Link href="/dashboard/planos" className="mt-4 inline-flex items-center gap-2 font-black text-[var(--av-blue)]">Abrir plano atualizado <ArrowRight className="h-4 w-4" /></Link></section>}
          <PerformanceBreakdown questions={questions} evaluations={evaluations} fallbackTheme={fallbackTheme} />
          {reviewing && <section aria-labelledby="quiz-review-title" className="mt-6 space-y-4"><h2 id="quiz-review-title" className="text-xl font-bold">Revisão das respostas</h2>{visibleReviewQuestions.map((item) => { const answer = selectedAnswers[item.id]; const evaluation = evaluations[item.id]; const correct = evaluation?.correct === true; return <article key={item.id} className="bg-[var(--av-surface)] border border-[var(--av-line)] rounded-2xl p-6"><div className="flex items-start gap-3"><span className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center ${item.tipo === 'discursiva' ? 'bg-[var(--av-warn-bg)] text-[var(--av-warn)]' : correct ? 'bg-[var(--av-ok-bg)] text-[var(--av-ok)]' : 'bg-[var(--av-danger-bg)] text-[var(--av-danger)]'}`}>{item.tipo === 'discursiva' ? <FileText className="w-4 h-4" /> : correct ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}</span><div className="min-w-0 flex-1"><h3 className="font-black">Questão {item.id}</h3><p className="mt-2 whitespace-pre-wrap break-words">{item.enunciado}</p><p className="mt-4 whitespace-pre-wrap break-words text-sm"><strong>Sua resposta:</strong> {answer || 'Não respondida'}</p><p className="text-sm mt-1 text-[var(--av-ok)]"><strong>Resposta esperada:</strong> {evaluation?.correctAnswer || 'Disponível após responder'}</p><p className="text-sm text-[var(--av-muted)] mt-3 bg-[var(--av-paper)] p-3 rounded-xl"><strong>Justificativa:</strong> {evaluation?.justification || 'Disponível após responder'}</p><SourceEvidence sources={evaluation?.sources} /></div></div></article>})}{reviewPageCount > 1 && <div className="flex items-center justify-center gap-3 pt-2"><button type="button" onClick={() => setReviewPage((page) => Math.max(1, page - 1))} disabled={reviewPage === 1} className="inline-flex items-center gap-2 rounded-xl border border-[var(--av-control)] bg-[var(--av-surface)] px-4 py-2.5 text-sm font-bold disabled:opacity-40"><ArrowLeft className="h-4 w-4" /> Anterior</button><span className="text-sm font-bold text-[var(--av-muted)]">Página {reviewPage} de {reviewPageCount}</span><button type="button" onClick={() => setReviewPage((page) => Math.min(reviewPageCount, page + 1))} disabled={reviewPage === reviewPageCount} className="inline-flex items-center gap-2 rounded-xl border border-[var(--av-control)] bg-[var(--av-surface)] px-4 py-2.5 text-sm font-bold disabled:opacity-40">Próxima <ArrowRight className="h-4 w-4" /></button></div>}</section>}
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell focusMode>
      <div className="brand-study work-page work-quiz mx-auto max-w-[1380px] px-4 py-5 sm:px-7 sm:py-7 lg:px-10 pb-16">
        <section className="rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)]">
          <div className="flex flex-col gap-5 border-b border-[var(--av-line)] px-5 py-5 sm:px-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-bold text-[var(--av-muted)] transition-colors hover:text-[var(--av-blue)]"><ArrowLeft className="h-4 w-4" /> Sair do simulado</Link>
              <h1 className="mt-2 break-words text-2xl font-semibold sm:text-3xl">{simulado.titulo}</h1>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
              <span role="status" className={'inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ' + (saveFailed ? 'bg-[var(--av-danger-bg)] text-[var(--av-danger)]' : hasPendingSave || saving ? 'bg-[var(--av-warn-bg)] text-[var(--av-warn)]' : 'bg-[var(--av-ok-bg)] text-[var(--av-ok)]')}>{hasPendingSave && !saveFailed || saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{saveFailed ? 'Falha ao salvar' : hasPendingSave || saving ? 'Salvando…' : 'Progresso salvo'}</span>
              {saveFailed && <button type="button" onClick={() => { void saveProgress(); }} className="text-xs font-bold text-[var(--av-blue)] underline">Salvar novamente</button>}
              {simulado.pauseAllowed && <button type="button" onClick={togglePause} className="inline-flex items-center gap-2 rounded-xl border border-[var(--av-line)] px-3 py-2 text-sm font-black">{paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}{paused ? 'Continuar' : 'Pausar'}</button>}
              <span className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[var(--av-line)] bg-[var(--av-paper)] px-3 py-2 text-sm font-semibold tabular-nums text-[var(--av-muted)]"><Clock3 className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{simulado.timeLimitMinutes ? 'Tempo restante: ' : 'Tempo decorrido: '}</span>{formatElapsedTime(simulado.timeLimitMinutes ? Math.max(0, simulado.timeLimitMinutes * 60 - elapsedSeconds) : elapsedSeconds)}</span>
            </div>
          </div>
          <div className="px-5 py-4 sm:px-7">
            <div className="flex items-center justify-between gap-3 text-sm"><p className="font-semibold">Questão {currentIndex + 1} <span className="font-medium text-[var(--av-muted)]">de {questions.length}</span></p><span className="font-semibold tabular-nums text-[var(--av-muted)]">{answeredCount}/{questions.length} respondidas</span></div>
            <div role="progressbar" aria-label="Questões respondidas" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answeredCount} className="mt-2 h-1.5 overflow-hidden rounded bg-slate-200"><div className="h-full bg-blue-800 motion-safe:transition-all" style={{ width: `${progress}%` }} /></div>
          </div>
        </section>

        {finalizationFailed && <div role="alert" className="brand-card mt-4"><p>Não foi possível finalizar. Seu simulado continua aberto.</p><button type="button" className="brand-cta mt-2" onClick={finishQuiz} disabled={saving}>Tentar finalizar novamente</button></div>}
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[224px_minmax(0,1fr)]">
          <aside className="work-quiz-map hidden rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] p-4 lg:sticky lg:top-6 lg:block">
            <div className="flex items-center justify-between"><div><h2 className="font-black">Mapa da prova</h2><p className="mt-1 text-xs text-[var(--av-muted)]">{Object.keys(confirmedAnswers).length} {Object.keys(confirmedAnswers).length === 1 ? 'respondida' : 'respondidas'}</p></div><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--av-soft)] font-black text-[var(--av-blue)]">{questions.length}</span></div>
            <QuestionNavigator questions={questions} currentIndex={currentIndex} confirmedAnswers={confirmedAnswers} markedQuestions={markedQuestions} freeNavigation={simulado.examMode} onSelect={moveToQuestion} vertical />
            <div className="mt-5 grid gap-2 border-t border-[var(--av-line)] pt-4 text-xs font-semibold text-[var(--av-muted)]"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-blue-700" /> Questão atual</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Respondida</span><span className="flex items-center gap-2"><Bookmark className="h-3 w-3 text-amber-600" /> Marcada para revisar</span></div>
          </aside>
          <div className="min-w-0">
            <details className="brand-card work-quiz-map group mb-4 !p-3 lg:hidden">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-bold">
                <span>Mapa de questões</span><span className="flex items-center gap-2">{Object.keys(confirmedAnswers).length}/{questions.length} <ChevronDown className="h-4 w-4 group-open:rotate-180" aria-hidden="true" /></span>
              </summary>
              <QuestionNavigator questions={questions} currentIndex={currentIndex} confirmedAnswers={confirmedAnswers} markedQuestions={markedQuestions} freeNavigation={simulado.examMode} onSelect={moveToQuestion} vertical />
            </details>

        <section className="min-w-0 rounded-xl border border-[var(--av-line)] bg-[var(--av-surface)] p-4 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[var(--av-soft)] px-3 py-1.5 text-xs font-black capitalize text-[var(--av-blue)]">{{ multipla_escolha: 'Múltipla escolha', certo_errado: 'Certo ou errado', discursiva: 'Discursiva' }[question.tipo]}</span><span className="rounded-full bg-[var(--av-warn-bg)] px-3 py-1.5 text-xs font-black text-[var(--av-warn)]">{question.dificuldade}</span>{simulado.examBoard !== 'GENERIC' && <span className="rounded-full bg-[var(--av-neutral)] px-3 py-1.5 text-xs font-black">{simulado.examBoard}</span>}</div><button type="button" aria-pressed={markedQuestions.includes(question.id)} onClick={() => setMarkedQuestions((current) => current.includes(question.id) ? current.filter((id) => id !== question.id) : [...current, question.id])} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-black ${markedQuestions.includes(question.id) ? 'bg-amber-100 text-amber-900' : 'bg-[var(--av-neutral)] text-[var(--av-muted)]'}`}><Bookmark className="h-4 w-4" fill={markedQuestions.includes(question.id) ? 'currentColor' : 'none'} /> Marcar para revisão</button></div>
          <h2 id="question-stem" className="mt-5 max-w-prose whitespace-pre-wrap break-words text-xl font-semibold leading-relaxed sm:text-2xl">{question.enunciado}</h2>
          {paused ? <div role="status" className="mt-7 rounded-xl border border-[var(--av-line)] bg-[var(--av-paper)] p-5 sm:p-8">
            <p className="font-semibold">Prova pausada</p><p className="mt-1 text-sm text-[var(--av-muted)]">O cronômetro está parado.</p>
          </div> : question.tipo === 'discursiva' ? <div className="mt-6">
            <label htmlFor="written-answer" className="mb-2 block text-sm font-semibold">Sua resposta</label>
            <textarea id="written-answer" aria-describedby="question-stem" value={selectedAnswers[question.id] || ''} onChange={(event) => { const answer = event.target.value; setSelectedAnswers((current) => ({ ...current, [question.id]: answer })); if (simulado.feedbackMode === 'DEFERRED' && confirmed) setConfirmedAnswers((current) => { const next = { ...current }; if (answer.trim()) next[question.id] = answer.trim(); else delete next[question.id]; return next; }); }} maxLength={10_000} disabled={saving || (confirmed && simulado.feedbackMode !== 'DEFERRED')} rows={7} className="w-full rounded-xl border border-[var(--av-control)] p-4 outline-none focus-visible:ring-2 focus-visible:ring-blue-700 disabled:bg-[var(--av-paper)]" />
          </div> : <fieldset className="mt-6 min-w-0 space-y-2" aria-describedby="question-stem">
            <legend className="mb-2 text-sm font-semibold">Selecione uma alternativa</legend>
            {question.opcoes.map((option) => {
              const selected = selectedAnswers[question.id] === option;
              const locked = confirmed && simulado.feedbackMode !== 'DEFERRED';
              const correctOption = locked && option === evaluations[question.id]?.correctAnswer;
              const wrong = locked && selected && !correctOption;
              return <label key={option} className={`flex min-h-12 min-w-0 items-start gap-3 rounded-lg border p-3 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-700 ${correctOption ? 'border-emerald-600 bg-[var(--av-ok-bg)] text-[var(--av-ok)]' : wrong ? 'border-red-600 bg-[var(--av-danger-bg)] text-[var(--av-danger)]' : selected ? 'border-blue-700 bg-[var(--av-soft)] text-[var(--av-ink)]' : 'border-[var(--av-control)]'} ${saving || locked ? '' : 'cursor-pointer hover:border-blue-700'}`}>
                <input type="radio" name="question-option" value={option} checked={selected} disabled={saving || locked} onChange={() => { setSelectedAnswers((current) => ({ ...current, [question.id]: option })); if (simulado.feedbackMode === 'DEFERRED' && confirmed) setConfirmedAnswers((current) => ({ ...current, [question.id]: option })); }} className="mt-1 h-4 w-4 shrink-0 accent-blue-800" />
                {question.tipo !== 'certo_errado' && <span className="shrink-0 font-semibold">{option.charAt(0)}.</span>}
                <span className="min-w-0 whitespace-pre-wrap break-words">{question.tipo === 'certo_errado' ? option : option.replace(/^[A-E]\)\s*/, '')}
                  {correctOption && <span className="mt-1 block text-xs font-semibold">Resposta correta</span>}
                  {wrong && <span className="mt-1 block text-xs font-semibold">Sua resposta · incorreta</span>}
                </span>
              </label>;
            })}
          </fieldset>}

          {confirmed && simulado.feedbackMode !== 'DEFERRED' && <><div className={`mt-7 rounded-2xl border p-5 ${question.tipo === 'discursiva' ? 'bg-[var(--av-soft)] border-blue-200' : evaluations[question.id]?.correct ? 'bg-[var(--av-ok-bg)] border-emerald-200' : 'bg-[var(--av-danger-bg)] border-red-200'}`}><h3 className="font-black text-lg">{question.tipo === 'discursiva' ? 'Compare sua resposta' : evaluations[question.id]?.correct ? 'Correto!' : 'Resposta incorreta'}</h3><p className="mt-3 text-sm"><strong>Resposta esperada:</strong> {evaluations[question.id]?.correctAnswer}</p><p className="mt-3 text-sm leading-relaxed"><strong>Justificativa:</strong> {evaluations[question.id]?.justification}</p><SourceEvidence sources={evaluations[question.id]?.sources} /></div><div className="mt-4"><button type="button" aria-expanded={reportOpen} onClick={() => setReportOpen((open) => !open)} className="inline-flex items-center gap-2 text-sm font-bold text-[var(--av-muted)] hover:text-[var(--av-blue)]"><MessageSquareWarning className="w-4 h-4" /> Reportar problema nesta questão</button>{reportOpen && <div className="mt-3 rounded-2xl border border-[var(--av-line)] bg-[var(--av-paper)] p-4"><label htmlFor="question-report" className="text-sm font-bold">O que precisa ser corrigido?</label><textarea id="question-report" value={reportMessage} onChange={(event) => setReportMessage(event.target.value.slice(0, 1000))} rows={3} className="mt-2 w-full rounded-xl border border-[var(--av-control)] bg-[var(--av-surface)] p-3 outline-none focus:ring-2 focus:ring-blue-600" placeholder="Ex.: a resposta não está no documento ou a justificativa ficou confusa." /><div className="mt-2 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setReportOpen(false)} className="px-4 py-2 text-sm font-bold text-[var(--av-muted)]">Cancelar</button><button type="button" onClick={reportQuestion} disabled={reporting || reportMessage.trim().length < 3} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{reporting ? 'Enviando...' : 'Enviar feedback'}</button></div></div>}</div></>}

          <div className="brand-quiz-actions mt-8 flex flex-col-reverse justify-between gap-3 border-t border-[var(--av-line)] pt-4 sm:flex-row"><button onClick={() => moveToQuestion(currentIndex - 1)} disabled={saving || currentIndex === 0} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--av-control)] px-5 py-3 font-bold transition-colors hover:bg-[var(--av-paper)] disabled:opacity-40"><ArrowLeft className="h-4 w-4" /> Anterior</button>{!confirmed ? <button onClick={confirmAnswer} disabled={saving || !selectedAnswers[question.id]} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-7 py-3 font-black text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40">Confirmar resposta <ArrowRight className="h-4 w-4" /></button> : currentIndex < questions.length - 1 ? <button onClick={() => moveToQuestion(currentIndex + 1)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-7 py-3 font-black text-white">Próxima questão <ArrowRight className="h-4 w-4" /></button> : <button onClick={finishQuiz} disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ffc400] px-7 py-3 font-black text-[#06183d]">Finalizar simulado <Award className="h-5 w-5" /></button>}</div>
        </section>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

function formatElapsedTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function SourceEvidence({ sources }: { sources?: QuestionEvaluation['sources'] }) {
  if (!sources?.length) return null;
  const excerpts = [...sources]
    .filter((source) => source.excerpt.trim() && Number.isSafeInteger(source.pageNumber) && source.pageNumber > 0)
    .sort((a, b) => a.pageNumber - b.pageNumber || b.similarity - a.similarity);
  if (!excerpts.length) return null;
  return <details className="brand-citation">
    <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 font-bold"><BookOpenCheck className="h-4 w-4" /> Trechos do material</summary>
    <div className="brand-muted mt-3 space-y-3 text-base">
      {excerpts.map((source, index) => <figure key={source.chunkId + ':' + index}>
        <figcaption className="mb-1 break-words font-bold">{source.documentName ? source.documentName + ' · ' : ''}Página {source.pageNumber}</figcaption>
        <blockquote className="break-words border-l-2 border-blue-200 pl-3 leading-relaxed">“{source.excerpt}”</blockquote>
      </figure>)}
    </div>
  </details>;
}

function QuestionNavigator({ questions, currentIndex, confirmedAnswers, markedQuestions, freeNavigation, onSelect, vertical = false }: { questions: PublicQuestion[]; currentIndex: number; confirmedAnswers: Record<number, string>; markedQuestions: number[]; freeNavigation: boolean; onSelect: (index: number) => void; vertical?: boolean }) {
  const answeredCount = Object.keys(confirmedAnswers).length;
  return <nav className={vertical ? 'dashboard-scrollbar mt-5 grid max-h-64 grid-cols-[repeat(auto-fit,minmax(2.25rem,1fr))] gap-1.5 overflow-y-auto p-1' : 'flex min-w-max gap-2'} aria-label="Navegação das questões">{questions.map((item, index) => { const answered = confirmedAnswers[item.id] !== undefined; const accessible = freeNavigation || index <= answeredCount; const marked = markedQuestions.includes(item.id); return <button key={item.id} type="button" disabled={!accessible} onClick={() => onSelect(index)} aria-current={index === currentIndex ? 'step' : undefined} aria-label={`Ir para questão ${item.id}${answered ? ', respondida' : ''}${marked ? ', marcada para revisar' : ''}`} className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--av-line)] bg-[var(--av-surface)] text-xs font-black text-[var(--av-muted)] transition-all hover:border-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-35 data-[current=true]:border-blue-700 data-[current=true]:bg-blue-700 data-[current=true]:text-white" data-current={index === currentIndex}>{item.id}{marked && <Bookmark className="absolute -left-1 -top-1 h-3.5 w-3.5 text-amber-600" fill="currentColor" />}{answered && index !== currentIndex && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700 text-white ring-2 ring-white"><Check className="h-2.5 w-2.5" /></span>}</button>})}</nav>;
}
