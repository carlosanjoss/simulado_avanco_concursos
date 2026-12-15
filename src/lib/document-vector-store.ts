import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '@/lib/embedding-text';
import { mapWithConcurrency } from '@/lib/question-generation';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import {
  buildPageChunks,
  getQuestionPageWindow,
  MAX_CHUNKS_PER_BATCH,
  PDF_PAGE_BATCH_SIZE,
  type PdfPageText,
} from '@/lib/pdf-batching';
import type { QuestionSource } from '@/types/quiz';

export { MAX_BATCH_TEXT_LENGTH, MAX_CHUNKS_PER_BATCH, PDF_PAGE_BATCH_SIZE } from '@/lib/pdf-batching';

const CONTEXT_CHUNKS_PER_QUESTION = 8;
const CONTEXT_CANDIDATES_PER_QUESTION = 20;
const CONTEXT_QUERY_CONCURRENCY = 4;

const RETRIEVAL_OBJECTIVES = [
  'definições, conceitos centrais e terminologia técnica',
  'relações de causa e efeito e consequências práticas',
  'etapas, procedimentos, métodos e ordem de execução',
  'comparações, diferenças, classificações e categorias',
  'regras, requisitos, condições, limites e exceções',
  'aplicações, exemplos, casos concretos e resolução de problemas',
  'dados, fórmulas, cálculos, grandezas e relações quantitativas',
  'argumentos, conclusões e implicações do conteúdo',
] as const;

export interface VectorDocument {
  id: string;
  user_id: string;
  file_name: string;
  file_hash: string;
  file_size: number;
  total_pages: number;
  total_batches: number;
  processed_batches: number;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  expires_at: string | null;
  ocr_pages: number;
  ocr_language: string | null;
  ocr_confidence: number | null;
  ocr_page_limit: number;
  archived_at: string | null;
  last_used_at: string | null;
}

export interface MaterialSummary {
  id: string;
  fileName: string;
  fileSize: number;
  totalPages: number;
  ocrPages: number;
  ocrLanguage: string | null;
  ocrConfidence: number | null;
  status: VectorDocument['status'];
  archivedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RetrievedQuestionContext {
  text: string;
  sources: QuestionSource[];
  pageWindow: { from: number; to: number };
  objective: string;
  domain: 'mathematics' | 'general';
}

interface StoredChunk {
  document_id: string;
  user_id: string;
  batch_index: number;
  chunk_index: number;
  page_number: number;
  text_content: string;
  content_hash: string;
  embedding: number[];
}

interface MatchedChunk {
  id: number | string;
  page_number: number;
  text_content: string;
  similarity: number;
}

function assertSupabaseResult(error: { message: string } | null, fallback: string): void {
  if (error) throw new Error(`${fallback}: ${error.message}`);
}

function looksMathematical(text: string): boolean {
  const terms = text.match(/\b(equa[cç][aã]o|teorema|fun[cç][aã]o|matriz|vetor|derivada|integral|probabilidade|estat[ií]stica|geometria|[aá]lgebra|fra[cç][aã]o|porcentagem|m[eé]dia|mediana|vari[aá]vel|logaritmo|seno|cosseno|hipotenusa|algoritmo|complexidade)\b/gi)?.length ?? 0;
  const expressions = text.match(/(?:\d\s*[+\-×÷*/=<>^]\s*\d|[A-Za-z]\s*=\s*[^\s,.]{1,20})/g)?.length ?? 0;
  return terms >= 2 || expressions >= 3;
}

function selectPageDiverseMatches(matches: MatchedChunk[]): MatchedChunk[] {
  const ranked = [...matches].sort((a, b) => b.similarity - a.similarity);
  const selected: MatchedChunk[] = [];
  const selectedPages = new Set<number>();

  for (const match of ranked) {
    if (selectedPages.has(match.page_number)) continue;
    selected.push(match);
    selectedPages.add(match.page_number);
    if (selected.length === CONTEXT_CHUNKS_PER_QUESTION) return selected;
  }
  for (const match of ranked) {
    if (selected.some((item) => String(item.id) === String(match.id))) continue;
    selected.push(match);
    if (selected.length === CONTEXT_CHUNKS_PER_QUESTION) break;
  }
  return selected;
}

function toSource(match: MatchedChunk, document: VectorDocument): QuestionSource {
  return {
    chunkId: String(match.id),
    documentId: document.id,
    documentName: document.file_name,
    pageNumber: match.page_number,
    excerpt: match.text_content,
    similarity: Math.round(match.similarity * 10_000) / 10_000,
  };
}

export async function createVectorDocument(input: {
  userId: string;
  fileName: string;
  fileHash: string;
  fileSize: number;
  totalPages: number;
  totalBatches: number;
  ocrPageLimit?: number;
  assertMaterialCapacity?: () => Promise<void>;
}): Promise<VectorDocument> {
  const supabase = await getSupabaseAdmin();
  const { data: existing, error: existingError } = await supabase
    .from('simulado_documents')
    .select('*')
    .eq('user_id', input.userId)
    .eq('file_hash', input.fileHash)
    .is('archived_at', null)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  assertSupabaseResult(existingError, 'VECTOR_DOCUMENT_LOOKUP_FAILED');
  if (existing && existing.total_pages === input.totalPages && existing.total_batches === input.totalBatches) {
    if (existing.status !== 'ready') await input.assertMaterialCapacity?.();
    return existing as VectorDocument;
  }

  await input.assertMaterialCapacity?.();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('simulado_documents')
    .insert({
      user_id: input.userId,
      file_name: input.fileName,
      file_hash: input.fileHash,
      file_size: input.fileSize,
      total_pages: input.totalPages,
      total_batches: input.totalBatches,
      ocr_page_limit: input.ocrPageLimit || 40,
      expires_at: expiresAt,
    })
    .select('*')
    .single();
  assertSupabaseResult(error, 'VECTOR_DOCUMENT_CREATE_FAILED');
  return data as VectorDocument;
}

export async function getVectorDocument(documentId: string, userId: string): Promise<VectorDocument | null> {
  const { data, error } = await (await getSupabaseAdmin())
    .from('simulado_documents')
    .select('*')
    .eq('id', documentId)
    .eq('user_id', userId)
    .maybeSingle();
  assertSupabaseResult(error, 'VECTOR_DOCUMENT_READ_FAILED');
  return data as VectorDocument | null;
}

export async function getVectorDocumentChunkCount(documentId: string): Promise<number> {
  const { count, error } = await (await getSupabaseAdmin())
    .from('simulado_chunks')
    .select('*', { count: 'exact', head: true })
    .eq('document_id', documentId);
  assertSupabaseResult(error, 'VECTOR_CHUNK_COUNT_FAILED');
  return count ?? 0;
}

export async function getOcrDocumentSummary(documentId: string): Promise<{ pages: number; confidence: number | null; pageNumbers: number[] }> {
  const { data, error } = await (await getSupabaseAdmin()).from('simulado_ocr_pages').select('page_number,confidence').eq('document_id', documentId)
  assertSupabaseResult(error, 'VECTOR_OCR_SUMMARY_FAILED')
  const values = (data || []).map((item) => Number(item.confidence)).filter(Number.isFinite)
  return { pages: values.length, confidence: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null, pageNumbers: (data || []).map((item) => Number(item.page_number)) }
}


export async function processVectorBatch(input: {
  document: VectorDocument;
  batchIndex: number;
  pages: Array<PdfPageText & { ocr?: { language: string; confidence: number; reason: 'empty' | 'partial'; reviewed: boolean } }>;
  embedTexts: (texts: string[]) => Promise<number[][]>;
}): Promise<{ chunks: number; alreadyProcessed: boolean }> {
  const { id: documentId, user_id: userId } = input.document;
  return prisma.$transaction(async (tx) => {
    // Transaction-scoped locks release on failure or disconnect, with no stale lease.
    const [batch] = await tx.$queryRaw<Array<{ locked: boolean }>>(Prisma.sql`
      SELECT pg_try_advisory_xact_lock(hashtextextended(${'pdf-batch:' + documentId + ':' + input.batchIndex}, 0)) AS locked
    `);
    if (!batch?.locked) throw new Error('PDF_PROCESSING_BUSY');
    const prior = await tx.$queryRaw<Array<{ chunk_count: number }>>(Prisma.sql`
      SELECT chunk_count FROM public.simulado_batches WHERE document_id = ${documentId}::uuid
        AND batch_index = ${input.batchIndex} AND status = 'complete'
    `);
    if (prior.length) return { chunks: prior[0].chunk_count, alreadyProcessed: true };
    const [user] = await tx.$queryRaw<Array<{ locked: boolean }>>(Prisma.sql`
      SELECT pg_try_advisory_xact_lock(hashtextextended(${'pdf-user:' + userId}, 0)) AS locked
    `);
    if (!user?.locked) throw new Error('PDF_PROCESSING_BUSY');
    const [global] = await tx.$queryRaw<Array<{ locked: boolean }>>(Prisma.sql`
      SELECT CASE WHEN pg_try_advisory_xact_lock(731021, 1) THEN true ELSE pg_try_advisory_xact_lock(731021, 2) END AS locked
    `);
    if (!global?.locked) throw new Error('PDF_PROCESSING_BUSY');

    const docs = await tx.$queryRaw<Array<{ ocr_page_limit: number }>>(Prisma.sql`
      SELECT ocr_page_limit FROM public.simulado_documents
      WHERE id = ${documentId}::uuid AND user_id = ${userId}
        AND status IN ('pending', 'processing') AND expires_at > now()
      FOR UPDATE
    `);
    if (!docs[0]) throw new Error('PDF_SESSION_UNAVAILABLE');
    const ocrPages = input.pages.flatMap(page => page.ocr ? [{ ...page, ocr: page.ocr }] : []);
    if (ocrPages.length) {
      const [{ count }] = await tx.$queryRaw<Array<{ count: number }>>(Prisma.sql`
        SELECT count(*)::integer AS count FROM public.simulado_ocr_pages WHERE document_id = ${documentId}::uuid
          AND page_number NOT IN (${Prisma.join(ocrPages.map(page => page.pageNumber))})
      `);
      if (count + ocrPages.length > docs[0].ocr_page_limit) throw new Error('PDF_OCR_LIMIT');
    }

    const chunks = buildPageChunks(input.pages);
    if (chunks.length > MAX_CHUNKS_PER_BATCH) throw new Error('BATCH_TOO_DENSE');
    const embeddings = chunks.length ? await input.embedTexts(chunks.map(chunk => chunk.text_content)) : [];
    if (embeddings.length !== chunks.length || embeddings.some(embedding =>
      embedding.length !== EMBEDDING_DIMENSIONS || embedding.some(value => !Number.isFinite(value)))) {
      throw new Error('INVALID_EMBEDDING_DIMENSIONS');
    }

    await tx.$executeRaw(Prisma.sql`DELETE FROM public.simulado_chunks
      WHERE document_id = ${documentId}::uuid AND batch_index = ${input.batchIndex}`);
    if (chunks.length) await tx.$executeRaw(Prisma.sql`
      INSERT INTO public.simulado_chunks
        (document_id, user_id, batch_index, chunk_index, page_number, text_content, content_hash, embedding)
      VALUES ${Prisma.join(chunks.map((chunk, index) => Prisma.sql`
        (${documentId}::uuid, ${userId}, ${input.batchIndex}, ${chunk.chunk_index}, ${chunk.page_number},
         ${chunk.text_content}, ${chunk.content_hash}, ${JSON.stringify(embeddings[index])}::extensions.vector)
      `))}
    `);
    if (ocrPages.length) await tx.$executeRaw(Prisma.sql`
      INSERT INTO public.simulado_ocr_pages
        (document_id, page_number, language, confidence, detection_reason, recognized_text, reviewed)
      VALUES ${Prisma.join(ocrPages.map(page => Prisma.sql`
        (${documentId}::uuid, ${page.pageNumber}, ${page.ocr.language}, ${page.ocr.confidence},
         ${page.ocr.reason}, ${page.text}, ${page.ocr.reviewed})
      `))}
      ON CONFLICT (document_id, page_number) DO UPDATE SET
        language = excluded.language, confidence = excluded.confidence,
        detection_reason = excluded.detection_reason, recognized_text = excluded.recognized_text,
        reviewed = excluded.reviewed, updated_at = now()
    `);
    const pageNumbers = input.pages.map(page => page.pageNumber);
    await tx.$executeRaw(Prisma.sql`
      INSERT INTO public.simulado_batches
        (document_id, batch_index, page_start, page_end, chunk_count, status, completed_at)
      VALUES (${documentId}::uuid, ${input.batchIndex}, ${Math.min(...pageNumbers)}, ${Math.max(...pageNumbers)},
        ${chunks.length}, 'complete', now())
    `);
    await tx.$executeRaw(Prisma.sql`
      UPDATE public.simulado_documents SET status = 'processing', updated_at = now(),
        processed_batches = (SELECT count(*)::integer FROM public.simulado_batches
          WHERE document_id = ${documentId}::uuid AND status = 'complete')
      WHERE id = ${documentId}::uuid AND user_id = ${userId}
    `);
    return { chunks: chunks.length, alreadyProcessed: false };
  }, { maxWait: 3000, timeout: 120000 });
}


export async function finalizeVectorDocument(document: VectorDocument, ocrPages = 0, ocrLanguage?: string, ocrConfidence?: number | null): Promise<{ chunkCount: number }> {
  const supabase = await getSupabaseAdmin();
  const { count: batchCount, error: batchError } = await supabase
    .from('simulado_batches')
    .select('*', { count: 'exact', head: true })
    .eq('document_id', document.id)
    .eq('status', 'complete');
  assertSupabaseResult(batchError, 'VECTOR_BATCH_COUNT_FAILED');
  if (batchCount !== document.total_batches) throw new Error('INCOMPLETE_DOCUMENT_BATCHES');

  const { count: chunkCount, error: chunkError } = await supabase
    .from('simulado_chunks')
    .select('*', { count: 'exact', head: true })
    .eq('document_id', document.id);
  assertSupabaseResult(chunkError, 'VECTOR_CHUNK_COUNT_FAILED');
  if (!chunkCount) throw new Error('EMPTY_PDF');

  const { error: updateError } = await supabase
    .from('simulado_documents')
    .update({ status: 'ready', processed_batches: batchCount, ocr_pages: ocrPages, ocr_language: ocrPages ? ocrLanguage || 'por' : null, ocr_confidence: ocrPages ? ocrConfidence ?? null : null, expires_at: null, updated_at: new Date().toISOString() })
    .eq('id', document.id)
    .eq('user_id', document.user_id);
  assertSupabaseResult(updateError, 'VECTOR_DOCUMENT_FINALIZE_FAILED');
  return { chunkCount };
}

export async function listVectorMaterials(userId: string, includeArchived = false): Promise<MaterialSummary[]> {
  let query = (await getSupabaseAdmin())
    .from('simulado_documents')
    .select('id,file_name,file_size,total_pages,ocr_pages,ocr_language,ocr_confidence,status,archived_at,last_used_at,created_at,updated_at')
    .eq('user_id', userId)
    .eq('status', 'ready')
    .order('updated_at', { ascending: false });
  if (!includeArchived) query = query.is('archived_at', null);
  const { data, error } = await query;
  assertSupabaseResult(error, 'VECTOR_MATERIAL_LIST_FAILED');
  return (data || []).map((item) => ({
    id: item.id,
    fileName: item.file_name,
    fileSize: item.file_size,
    totalPages: item.total_pages,
    ocrPages: item.ocr_pages || 0,
    ocrLanguage: item.ocr_language || null,
    ocrConfidence: item.ocr_confidence ?? null,
    status: item.status,
    archivedAt: item.archived_at,
    lastUsedAt: item.last_used_at,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  })) as MaterialSummary[];
}

export async function updateVectorMaterial(documentId: string, userId: string, data: { fileName?: string; archived?: boolean }): Promise<void> {
  const update: Record<string, string | null> = { updated_at: new Date().toISOString() };
  if (data.fileName !== undefined) update.file_name = data.fileName;
  if (data.archived !== undefined) update.archived_at = data.archived ? new Date().toISOString() : null;
  const { error } = await (await getSupabaseAdmin()).from('simulado_documents').update(update).eq('id', documentId).eq('user_id', userId).eq('status', 'ready');
  assertSupabaseResult(error, 'VECTOR_MATERIAL_UPDATE_FAILED');
}

export async function markVectorMaterialUsed(documentId: string, userId: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await (await getSupabaseAdmin()).from('simulado_documents').update({ last_used_at: now, updated_at: now }).eq('id', documentId).eq('user_id', userId);
  assertSupabaseResult(error, 'VECTOR_MATERIAL_USE_FAILED');
}

export async function getDocumentQuestionContexts(
  document: VectorDocument,
  embedTexts: (texts: string[]) => Promise<number[][]>,
  focus?: string,
  questionCount = 30,
): Promise<Map<number, RetrievedQuestionContext>> {
  if (document.status !== 'ready') throw new Error('VECTOR_DOCUMENT_NOT_READY');

  const focusItems = focus?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];
  const plans = Array.from({ length: questionCount }, (_, index) => {
    const pageWindow = getQuestionPageWindow(index, document.total_pages, questionCount);
    const objective = RETRIEVAL_OBJECTIVES[index % RETRIEVAL_OBJECTIVES.length];
    const focusItem = focusItems.length ? focusItems[index % focusItems.length] : '';
    const query = [focusItem, objective, 'conteúdo específico e verificável para elaborar uma questão'].filter(Boolean).join('; ');
    return { pageWindow, objective, query };
  });
  const queryEmbeddings = await embedTexts(plans.map((plan) => plan.query));
  const contexts = new Map<number, RetrievedQuestionContext>();
  const supabase = await getSupabaseAdmin();

  await mapWithConcurrency(plans.map((_, index) => index), CONTEXT_QUERY_CONCURRENCY, async (index) => {
    const plan = plans[index];
    const primary = await supabase.rpc('match_simulado_chunks', {
      query_embedding: queryEmbeddings[index],
      match_threshold: -1,
      match_count: CONTEXT_CANDIDATES_PER_QUESTION,
      p_document_id: document.id,
      p_user_id: document.user_id,
      p_page_from: plan.pageWindow.from,
      p_page_to: plan.pageWindow.to,
    });
    assertSupabaseResult(primary.error, 'VECTOR_SEARCH_FAILED');
    let matches = (primary.data || []) as MatchedChunk[];

    if (matches.length < CONTEXT_CHUNKS_PER_QUESTION) {
      const expandedFrom = Math.max(1, plan.pageWindow.from - 3);
      const expandedTo = Math.min(document.total_pages, plan.pageWindow.to + 3);
      const expanded = await supabase.rpc('match_simulado_chunks', {
        query_embedding: queryEmbeddings[index],
        match_threshold: -1,
        match_count: CONTEXT_CANDIDATES_PER_QUESTION,
        p_document_id: document.id,
        p_user_id: document.user_id,
        p_page_from: expandedFrom,
        p_page_to: expandedTo,
      });
      assertSupabaseResult(expanded.error, 'VECTOR_SEARCH_FAILED');
      matches = Array.from(new Map(
        [...matches, ...((expanded.data || []) as MatchedChunk[])].map((item) => [String(item.id), item]),
      ).values());
    }

    const selected = selectPageDiverseMatches(matches);
    if (selected.length === 0) throw new Error(`VECTOR_CONTEXT_EMPTY:${index + 1}`);
    const ordered = [...selected].sort((a, b) => a.page_number - b.page_number || b.similarity - a.similarity);
    const text = ordered
      .map((match) => `[Fonte chunk ${match.id} | Página ${match.page_number} | Similaridade ${match.similarity.toFixed(3)}]\n${match.text_content}`)
      .join('\n\n');
    contexts.set(index + 1, {
      text,
      sources: ordered.map((match) => toSource(match, document)),
      pageWindow: plan.pageWindow,
      objective: plan.objective,
      domain: looksMathematical(text) ? 'mathematics' : 'general',
    });
  });

  return contexts;
}

export async function deleteVectorDocument(documentId: string, userId: string): Promise<void> {
  const { error } = await (await getSupabaseAdmin())
    .from('simulado_documents')
    .delete()
    .eq('id', documentId)
    .eq('user_id', userId);
  assertSupabaseResult(error, 'VECTOR_DOCUMENT_DELETE_FAILED');
}

export const vectorStoreMetadata = {
  model: EMBEDDING_MODEL,
  dimensions: EMBEDDING_DIMENSIONS,
  batchSize: PDF_PAGE_BATCH_SIZE,
  chunksPerQuestion: CONTEXT_CHUNKS_PER_QUESTION,
};
