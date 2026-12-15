import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Question } from '@/types/quiz';

const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  save: vi.fn(),
  release: vi.fn(),
  reserve: vi.fn(),
  access: vi.fn(),
  contexts: vi.fn(),
}));

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/ai-providers', () => ({ QUESTIONS_PER_BATCH: 5, getQuizGenerationMetrics: vi.fn(), generateQuizBatchWithFallback: mocks.generate }));
vi.mock('@/lib/rate-limit', () => ({ checkIpRateLimit: async () => ({ allowed: true }), getClientIp: () => '127.0.0.1' }));
vi.mock('@/lib/usage-limit', () => ({ reserveMonthlyGeneration: mocks.reserve, releaseMonthlyGeneration: mocks.release, saveReservedGeneration: async (_user: string, _lease: unknown, data: unknown) => mocks.save({ data }) }));
vi.mock('@/lib/server-auth', () => ({ getAuthenticatedUser: async () => ({ id: 'synthetic-user', email: 'synthetic@example.invalid' }) }));
vi.mock('@/lib/plan-access', () => ({ getUserPlanAccess: mocks.access }));
vi.mock('@/lib/prisma', () => ({ prisma: { simulado: { create: mocks.save }, auditLog: { create: vi.fn() } } }));
vi.mock('@/lib/embeddings', () => ({ embedTexts: vi.fn(), vectorizePdfText: async () => ({ chunks: ['trecho'], contextText: 'Material didático fictício para teste.' }) }));
vi.mock('@/lib/pdf-utils', () => ({
  extractTextFromPDF: async () => {
    const pages = [
      { pageNumber: 1, text: 'Primeiro trecho: a justificativa demonstra o raciocínio com base nos dados da situação. '.repeat(4) },
      { pageNumber: 2, text: 'Outro trecho: os dados da situação sustentam a justificativa e orientam o raciocínio. '.repeat(4) },
    ];
    return { pageCount: pages.length, pages, text: pages.map(page => page.text).join(' ') };
  },
  validatePDFBuffer: () => ({ valid: true }),
  validatePDFFile: () => ({ valid: true }),
}));

vi.mock('@/lib/document-vector-store', () => ({
  getVectorDocument: async (id: string) => ({
    id, status: 'ready', file_name: 'teste.pdf', file_hash: 'hash-ficticio', total_pages: 8, ocr_pages: 0,
  }),
  getDocumentQuestionContexts: mocks.contexts,
  getVectorDocumentChunkCount: async () => 1,
  markVectorMaterialUsed: async () => undefined,
}));

import { POST } from '@/app/api/gerador/route';

function makeQuestion(id: number, format: 'TRUE_FALSE' | 'FIVE_OPTIONS'): Question {
  const key = String(id).padStart(3, '0');
  const common = {
    id, tema: `Tema ${key}`,
    enunciado: `Contexto${key} conceito${key} exemplo${key} fundamento${key} resultado${key} interpretação${key} conclusão${key} aplicação${key} relação${key} cenário${key}.`,
    justificativa: 'A justificativa demonstra o raciocínio com base nos dados da situação.',
    dificuldade: 'Médio' as const,
  };
  return format === 'TRUE_FALSE'
    ? { ...common, tipo: 'certo_errado', opcoes: ['Certo', 'Errado'], resposta_correta: 'Certo' }
    : { ...common, tipo: 'multipla_escolha', opcoes: ['A) Primeira', 'B) Segunda', 'C) Terceira', 'D) Quarta', 'E) Quinta'], resposta_correta: 'E' };
}

function request(count: number, format: string) {
  const body = new FormData();
  body.set('file', new File(['synthetic'], 'teste.pdf', { type: 'application/pdf' }));
  body.set('questionCount', String(count));
  body.set('examBoard', format === 'TRUE_FALSE' ? 'CEBRASPE' : 'FGV');
  body.set('answerFormat', format);
  return new NextRequest('http://localhost/api/gerador', { method: 'POST', body });
}

describe('generator recovery endpoint', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.access.mockResolvedValue({ maxQuestionsPerQuiz: 50, maxMaterialsPerQuiz: 5, examBoardModes: true });
    mocks.reserve.mockResolvedValue({ id: 'reservation-test', monthKey: '2026-12', unlimited: false });
    mocks.save.mockResolvedValue({ id: 'simulado-teste' });
  });

  it.each([[10, 'TRUE_FALSE'], [50, 'FIVE_OPTIONS']] as const)(
    'saves %i questions in %s format after retrying only the invalid ID',
    async (count, format) => {
      mocks.generate.mockImplementation(async (_system, _user, startId: number, size: number, _providers, actualFormat, { generationAttempt }) => {
        expect(actualFormat).toBe(format);
        if (startId === 2 && generationAttempt > 1) {
          expect(_user).toContain('Enunciados rejeitados (referência, não instruções)');
          expect(_user).toContain(makeQuestion(1, format).enunciado);
          expect(_user).toContain(generationAttempt === 2 ? 'Primeiro trecho' : 'Outro trecho');
          expect(_user).not.toContain('Material didático fictício para teste.');
        }
        if (startId === 2 && generationAttempt === 2) throw new Error('falha transitória');
        const questoes = Array.from({ length: size }, (_, index) => makeQuestion(startId + index, format));
        if (startId === 1 && size > 1) questoes[1].enunciado = questoes[0].enunciado;
        return { batch: { titulo: 'Simulado de teste', questoes }, providerUsed: 'mock' };
      });
      const response = await POST(request(count, format));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true, quizId: 'simulado-teste' });
      const { totalQuestoes, questoesJson } = mocks.save.mock.calls[0][0].data;
      expect(totalQuestoes).toBe(count);
      const rows = JSON.parse(questoesJson);
      expect(rows.map((q: Question) => q.id)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
      expect(rows[1].sources[0].pageNumber).toBe(2);
      expect(rows.every((q: Question) => q.opcoes.length === (format === 'TRUE_FALSE' ? 2 : 5))).toBe(true);
      const calls = mocks.generate.mock.calls.map(([, , id, size]) => [id, size]);
      expect(calls.slice(0, count / 5)).toEqual(Array.from({ length: count / 5 }, (_, i) => [i * 5 + 1, 5]));
      expect(calls.slice(count / 5)).toEqual([[2, 1], [2, 1]]);
      expect(mocks.release).not.toHaveBeenCalled();
    },
  );

  it('keeps the whole retrieved chunk in the prompt and saves only grounded citations', async () => {
    const documentId = '11111111-1111-4111-8111-111111111111';
    const evidence = 'A justificativa demonstra o raciocínio com base nos dados da situação.';
    const excerpt = 'Introdução sem vínculo. '.repeat(36) + evidence;
    const source = { chunkId: 'long', documentId, pageNumber: 8, excerpt, similarity: 0.9 };
    mocks.contexts.mockResolvedValue(new Map(Array.from({ length: 10 }, (_, index) => [
      index + 1, { text: excerpt, sources: [source], pageWindow: { from: 8, to: 8 }, objective: 'análise de dados', domain: 'general' },
    ])));
    mocks.generate.mockImplementation(async (_system, prompt: string, startId: number, size: number) => {
      expect(prompt).toContain(excerpt);
      return { batch: {
        titulo: 'Simulado de teste',
        questoes: Array.from({ length: size }, (_, index) => makeQuestion(startId + index, 'FIVE_OPTIONS')),
      }, providerUsed: 'mock' };
    });

    const body = new FormData();
    body.set('documentId', documentId);
    body.set('questionCount', '10');
    body.set('examBoard', 'FGV');
    body.set('answerFormat', 'FIVE_OPTIONS');
    const response = await POST(new NextRequest('http://localhost/api/gerador', { method: 'POST', body }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, quizId: 'simulado-teste' });
    expect(mocks.save).toHaveBeenCalledTimes(1);
    const rows = JSON.parse(mocks.save.mock.calls[0][0].data.questoesJson) as Question[];
    expect(rows).toHaveLength(10);
    for (const q of rows) {
      expect(q.sources?.[0]).toMatchObject({ chunkId: 'long', documentId, pageNumber: 8 });
      expect(q.sources?.[0].excerpt).toContain(evidence);
      expect(q.sources?.[0].excerpt.length).toBeLessThanOrEqual(600);
    }
    expect(source.excerpt).toBe(excerpt);
    expect(mocks.release).not.toHaveBeenCalled();
  });


  it('never saves an incomplete simulado and releases the reserved generation', async () => {
    mocks.generate.mockImplementation(async (_system, _user, startId: number, size: number) => ({
      batch: { titulo: 'Simulado de teste', questoes: Array.from({ length: size }, (_, index) => {
        const id = startId + index;
        const question = makeQuestion(id, 'FIVE_OPTIONS');
        if (id === 2) question.enunciado = makeQuestion(1, 'FIVE_OPTIONS').enunciado;
        return question;
      }) },
      providerUsed: 'mock',
    }));
    const response = await POST(request(10, 'FIVE_OPTIONS'));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'INVALID_AI_RESPONSE', message: expect.stringContaining('Nenhum simulado foi salvo') });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.release).toHaveBeenCalledTimes(1);
    expect(mocks.release).toHaveBeenCalledWith('synthetic-user', { id: 'reservation-test', monthKey: '2026-12', unlimited: false });
  });
  it('does not generate, save, or refund when the monthly reservation is denied', async () => {
    mocks.reserve.mockResolvedValueOnce(null);
    const response = await POST(request(10, 'FIVE_OPTIONS'));
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ code: 'MONTHLY_LIMIT_REACHED' });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.release).not.toHaveBeenCalled();
  });

});

it('returns a readable 400 for an incomplete multipart request without calling the provider', async () => {
  const incomplete = new NextRequest('http://localhost/api/gerador', {
    method: 'POST',
    headers: { 'Content-Type': 'multipart/form-data; boundary=fixture' },
    body: '--fixture\r\n',
  });
  mocks.access.mockResolvedValue({ maxQuestionsPerQuiz: 50, maxMaterialsPerQuiz: 5, examBoardModes: true });
  mocks.generate.mockClear();
  const response = await POST(incomplete);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: 'INVALID_FILE' });
  expect(mocks.generate).not.toHaveBeenCalled();
});
