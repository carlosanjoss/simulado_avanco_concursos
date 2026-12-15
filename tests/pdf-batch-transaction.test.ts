
import { describe, expect, it, vi } from 'vitest';
import type { VectorDocument } from '@/lib/document-vector-store';

const db = vi.hoisted(() => ({ query: vi.fn(), execute: vi.fn(), transaction: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/prisma', () => ({ prisma: { $transaction: db.transaction } }));
vi.mock('@/lib/supabase-admin', () => ({ getSupabaseAdmin: vi.fn() }));
import { processVectorBatch } from '@/lib/document-vector-store';

const fixture = () => ({
  document: { id: '11111111-1111-4111-8111-111111111111', user_id: 'fixture' } as VectorDocument,
  batchIndex: 0,
  pages: [{ pageNumber: 1, text: 'Texto suficiente para formar um trecho de referência sobre matemática. '.repeat(3),
    ocr: { language: 'por', confidence: 88, reason: 'partial' as const, reviewed: true } }],
  embedTexts: vi.fn(async (texts: string[]) => texts.map(() => Array(384).fill(0))),
});

describe('transactional PDF batch', () => {
  it('stops before embeddings and writes if another worker holds the batch', async () => {
    vi.resetAllMocks();
    db.transaction.mockImplementation(fn => fn({ $queryRaw: db.query, $executeRaw: db.execute }));
    db.query.mockResolvedValueOnce([{ locked: false }]);
    const input = fixture();
    await expect(processVectorBatch(input)).rejects.toThrow('PDF_PROCESSING_BUSY');
    expect(input.embedTexts).not.toHaveBeenCalled();
    expect(db.execute).not.toHaveBeenCalled();
  });
  it('acknowledges a persisted batch without recomputing or changing data', async () => {
    vi.resetAllMocks();
    db.transaction.mockImplementation(fn => fn({ $queryRaw: db.query, $executeRaw: db.execute }));
    db.query.mockResolvedValueOnce([{ locked: true }]).mockResolvedValueOnce([{ chunk_count: 4 }]);
    const input = fixture();
    await expect(processVectorBatch(input)).resolves.toEqual({ chunks: 4, alreadyProcessed: true });
    expect(input.embedTexts).not.toHaveBeenCalled();
    expect(db.execute).not.toHaveBeenCalled();
  });
  it('writes chunks, OCR, completion and document count through a single transaction', async () => {
    vi.resetAllMocks();
    db.transaction.mockImplementation(fn => fn({ $queryRaw: db.query, $executeRaw: db.execute }));
    db.query.mockResolvedValueOnce([{ locked: true }]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ locked: true }]).mockResolvedValueOnce([{ locked: true }])
      .mockResolvedValueOnce([{ ocr_page_limit: 40 }]).mockResolvedValueOnce([{ count: 0 }]);
    db.execute.mockResolvedValue(1);
    const input = fixture();
    await expect(processVectorBatch(input)).resolves.toMatchObject({ alreadyProcessed: false });
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(input.embedTexts).toHaveBeenCalledTimes(1);
    const sql = db.execute.mock.calls.map(([statement]) => statement.strings.join(' '));
    expect(sql).toHaveLength(5);
    expect(sql[1]).toContain('INSERT INTO public.simulado_chunks');
    expect(sql[2]).toContain('INSERT INTO public.simulado_ocr_pages');
    expect(sql[3]).toContain('INSERT INTO public.simulado_batches');
    expect(sql[4]).toContain('processed_batches');
  });
});
