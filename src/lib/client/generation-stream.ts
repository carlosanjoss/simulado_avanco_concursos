export interface GenerationProgress {
  phase: 'retrieving' | 'generating' | 'deduplicating' | 'saving';
  completed: number;
  total: number;
  failed: number;
  attempt: number;
  message: string;
}

export async function readGenerationStream(
  response: Response,
  onProgress: (progress: GenerationProgress) => void,
): Promise<{ quizId: string }> {
  if (!response.body) throw new Error('O navegador não conseguiu acompanhar a geração em tempo real.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let ended = false;

  const consumeLine = (line: string): { quizId: string } | undefined => {
    if (!line.trim()) return;
    let event: ({ type: 'progress' } & GenerationProgress) | { type: 'complete'; quizId?: unknown } | { type: 'error'; message?: string };
    try {
      event = JSON.parse(line);
      if (!event || typeof event !== 'object' || !('type' in event)) throw new Error();
    } catch {
      throw new Error('A resposta da geração chegou incompleta ou inválida. Confira seus simulados antes de tentar novamente.');
    }
    if (event.type === 'progress') onProgress(event);
    if (event.type === 'complete') {
      if (typeof event.quizId !== 'string' || !event.quizId.trim()) throw new Error('A geração terminou sem devolver o simulado.');
      return { quizId: event.quizId };
    }
    if (event.type === 'error') throw new Error(event.message || 'Não foi possível gerar o simulado.');
  };

  try {
    while (!ended) {
      const { done, value } = await reader.read();
      ended = done;
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const completed = consumeLine(line);
        if (completed) return completed;
      }
    }
    const completed = consumeLine(buffer);
    if (!completed) throw new Error('A geração terminou sem devolver o simulado. Confira seus simulados antes de tentar novamente.');
    return completed;
  } finally {
    if (!ended) void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
