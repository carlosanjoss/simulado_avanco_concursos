import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(), document: vi.fn(), finalize: vi.fn(), count: vi.fn(), materials: vi.fn(),
}));
vi.mock('@/lib/rate-limit', () => ({ checkPdfMetadataRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: async () => ({ id: 'synthetic-user' }) }));
vi.mock('@/lib/supabase-admin', () => ({ isSupabaseVectorConfigured: () => true }));
vi.mock('@/lib/plan-access', () => ({ getUserPlanAccess: async () => ({ ocr: false, materialLimit: 3 }) }));
vi.mock('@/lib/document-vector-store', () => ({
  PDF_PAGE_BATCH_SIZE: 5, vectorStoreMetadata: { batchSize: 5 },
  createVectorDocument: mocks.create, getVectorDocument: mocks.document,
  getOcrDocumentSummary: async () => ({ pages: 0, confidence: null }),
  finalizeVectorDocument: mocks.finalize, getVectorDocumentChunkCount: mocks.count,
  listVectorMaterials: mocks.materials,
}));
import { POST as finalize } from '@/app/api/pdf-processing/finalize/route';
import { POST as session } from '@/app/api/pdf-processing/session/route';

const documentId = '53ba75bd-5b8e-400f-844c-f997d35cbc44';
function request(route: string, data: object) {
  return new NextRequest('http://localhost/api/pdf-processing/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
}
const sessionPayload = { fileName: 'aula.pdf', fileHash: 'a'.repeat(64), fileSize: 1000, totalPages: 1, totalBatches: 1 };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.count.mockResolvedValue(8);
  mocks.materials.mockResolvedValue([{}, {}, {}]);
});

it('does not overwrite or charge capacity again when retrying a finalized upload', async () => {
  mocks.document.mockResolvedValue({ id: documentId, status: 'ready', ocr_pages: 0, expires_at: null });
  const response = await finalize(request('finalize', { documentId }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ chunkCount: 8 });
  expect(mocks.materials).not.toHaveBeenCalled();
  expect(mocks.finalize).not.toHaveBeenCalled();
});

it('reports an expired pending upload before trying to modify it', async () => {
  mocks.document.mockResolvedValue({ id: documentId, status: 'processing', expires_at: '2026-01-01T00:00:00Z' });
  const response = await finalize(request('finalize', { documentId }));
  expect(response.status).toBe(410);
  expect(mocks.finalize).not.toHaveBeenCalled();
});

it('allows the session route to reuse a ready file without additional library capacity', async () => {
  mocks.create.mockResolvedValue({ id: documentId, status: 'ready', processed_batches: 1 });
  const response = await session(request('session', sessionPayload));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ documentId, reused: true, chunkCount: 8 });
  expect(mocks.materials).not.toHaveBeenCalled();
});

it('continues to enforce capacity when a new upload needs a slot', async () => {
  mocks.create.mockImplementation(async (input) => input.assertMaterialCapacity());
  const response = await session(request('session', sessionPayload));
  expect(response.status).toBe(403);
  expect(mocks.materials).toHaveBeenCalledTimes(1);
});
