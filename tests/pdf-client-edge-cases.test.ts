import { afterEach, expect, it, vi } from 'vitest';
import { requestPdfProcessingJson } from '@/lib/client/pdf-batch-processor';
import { readGenerationStream } from '@/lib/client/generation-stream';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([400, 403, 410, 413])('does not resend a rejected PDF request (HTTP %i)', async (status) => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ error: 'O PDF não pôde ser processado.' }, { status }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(requestPdfProcessingJson('/pdf', { method: 'POST' })).rejects.toThrow('O PDF não pôde ser processado.');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('retries transient PDF errors and returns the successful attempt', async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ error: 'Tente novamente.' }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ success: true }));
  vi.stubGlobal('fetch', fetchMock);
  const result = requestPdfProcessingJson('/pdf', { method: 'POST' });
  await vi.advanceTimersByTimeAsync(700);
  await expect(result).resolves.toEqual({ success: true });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('does not accept an interrupted or malformed stream as a saved simulado', async () => {
  const completedWithoutId = new Response('{"type":"complete"}\n');
  await expect(readGenerationStream(completedWithoutId, vi.fn())).rejects.toThrow('sem devolver o simulado');
  const fragmented = new Response('{"type":"progr');
  await expect(readGenerationStream(fragmented, vi.fn())).rejects.toThrow('incompleta ou inválida');
});

it('accepts valid progress and a terminal event even without a final newline', async () => {
  const progress = vi.fn();
  const response = new Response('{"type":"progress","phase":"saving","message":"Salvando"}\n{"type":"complete","quizId":"teste"}');
  await expect(readGenerationStream(response, progress)).resolves.toEqual({ quizId: 'teste' });
  expect(progress).toHaveBeenCalledTimes(1);
});

it('releases the reader on a terminal event without waiting for network close', async () => {
  const cancel = vi.fn();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"type":"complete","quizId":"teste"}\n'));
    },
    cancel,
  });
  await expect(readGenerationStream(new Response(stream), vi.fn())).resolves.toEqual({ quizId: 'teste' });
  expect(cancel).toHaveBeenCalledTimes(1);
});
