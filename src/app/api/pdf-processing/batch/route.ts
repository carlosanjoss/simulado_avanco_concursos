import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BodyLimitError, readBoundedJson, PDF_BATCH_JSON_BYTES } from '@/lib/bounded-request';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { embedTexts } from '@/lib/embeddings';
import {
  getVectorDocument,
  getOcrDocumentSummary,
  MAX_BATCH_TEXT_LENGTH,
  PDF_PAGE_BATCH_SIZE,
  processVectorBatch,
} from '@/lib/document-vector-store';
import { checkPdfBatchRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSupabaseVectorConfigured } from '@/lib/supabase-admin';
import { getUserPlanAccess } from '@/lib/plan-access';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

const pageSchema = z.object({
  pageNumber: z.number().int().min(1).max(400),
  text: z.string().max(200_000),
  ocr: z.object({ confidence: z.number().int().min(0).max(100), language: z.enum(['por', 'eng', 'spa', 'fra']), reason: z.enum(['empty', 'partial']), reviewed: z.boolean() }).strict().optional(),
}).strict();

const batchSchema = z.object({
  documentId: z.string().uuid(),
  batchIndex: z.number().int().min(0).max(79),
  pages: z.array(pageSchema).min(1).max(PDF_PAGE_BATCH_SIZE),
}).strict();

export async function POST(request: NextRequest) {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return NextResponse.json({ success: true, batchIndex: 0 });
  }
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  const userId = user.id;
  if (!isSupabaseVectorConfigured()) {
    return NextResponse.json({ error: 'Processamento em lotes não configurado' }, { status: 503 });
  }
  const limits = await Promise.all([
    checkPdfBatchRateLimit('ip:' + getClientIp(request)),
    checkPdfBatchRateLimit('user:' + userId),
  ]).catch(() => null);
  if (!limits) return NextResponse.json({ error: 'Processamento de PDF indisponível. Tente novamente.' }, { status: 503 });
  if (limits.some(limit => !limit.allowed)) return NextResponse.json({ error: 'Muitas solicitações.' }, { status: 429 });

  let body: unknown;
  try { body = await readBoundedJson(request, PDF_BATCH_JSON_BYTES); }
  catch (error) {
    if (error instanceof BodyLimitError) return NextResponse.json({ error: 'O corpo da requisição excede o limite.' }, { status: 413 });
    return NextResponse.json({ error: 'Não foi possível ler a requisição.' }, { status: 400 });
  }
  const parsed = batchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Lote inválido' }, { status: 400 });
  const { documentId, batchIndex, pages } = parsed.data;
  if (pages.reduce((sum, page) => sum + page.text.length, 0) > MAX_BATCH_TEXT_LENGTH) {
    return NextResponse.json({ error: 'O lote possui texto demais.' }, { status: 413 });
  }

  try {
    const document = await getVectorDocument(documentId, userId);
    if (!document) return NextResponse.json({ error: 'Documento não encontrado' }, { status: 404 });
    if (document.expires_at && new Date(document.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: 'A sessão de processamento expirou.' }, { status: 410 });
    }
    if (batchIndex >= document.total_batches) {
      return NextResponse.json({ error: 'Índice do lote inválido.' }, { status: 400 });
    }
    const incomingOcrPages = pages.filter((page) => page.ocr).length;
    if (incomingOcrPages > 0) {
      const access = await getUserPlanAccess(user);
      if (!access.ocr) return NextResponse.json({ error: 'O processamento OCR está disponível no plano Pro.' }, { status: 403 });
      const summary = await getOcrDocumentSummary(documentId);
      const knownPages = new Set(summary.pageNumbers);
      const newPages = pages.filter((page) => page.ocr && !knownPages.has(page.pageNumber)).length;
      if (summary.pages + newPages > (document.ocr_page_limit || 40)) return NextResponse.json({ error: `O limite é de ${document.ocr_page_limit || 40} páginas OCR por material.` }, { status: 413 });
    }

    const expectedStart = batchIndex * PDF_PAGE_BATCH_SIZE + 1;
    const expectedEnd = Math.min(document.total_pages, expectedStart + PDF_PAGE_BATCH_SIZE - 1);
    const receivedPages = pages.map((page) => page.pageNumber);
    const expectedPages = Array.from({ length: expectedEnd - expectedStart + 1 }, (_, index) => expectedStart + index);
    if (receivedPages.some((page, index) => page !== expectedPages[index]) || receivedPages.length !== expectedPages.length) {
      return NextResponse.json({ error: 'As páginas do lote estão incompletas ou fora de ordem.' }, { status: 400 });
    }

    const result = await processVectorBatch({ document, batchIndex, pages, embedTexts });
    return NextResponse.json({ success: true, batchIndex, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    console.error('PDF vector batch failed:', message);
    if (message === 'PDF_PROCESSING_BUSY') return NextResponse.json({ error: 'Há outro lote em processamento. Aguarde e tente novamente.' }, { status: 429, headers: { 'Retry-After': '2' } });
    if (message === 'PDF_SESSION_UNAVAILABLE') return NextResponse.json({ error: 'A sessão de processamento não está disponível.' }, { status: 409 });
    if (message === 'PDF_OCR_LIMIT') return NextResponse.json({ error: 'O limite de OCR do material foi atingido.' }, { status: 413 });
    if (message === 'BATCH_TOO_DENSE') {
      return NextResponse.json({ error: 'O lote gerou trechos demais para processamento seguro.' }, { status: 413 });
    }
    return NextResponse.json({ error: 'Não foi possível processar este lote.' }, { status: 500 });
  }
}
