import { QUESTION_SOURCE_EXCERPT_MAX_LENGTH, type Question, type QuestionSource } from '@/types/quiz';
import { createHash } from 'node:crypto';

export const QUESTION_GENERATION_CONCURRENCY = 4;
export const QUESTION_GENERATION_ATTEMPTS = 3;
export const QUESTION_GENERATION_BUDGET_MS = 255_000;
export const QUESTION_PROVIDER_ATTEMPT_MS = 40_000;

export const DUPLICATE_BIGRAM_THRESHOLD = 0.72;
export const DUPLICATE_CONTAINMENT_THRESHOLD = 0.82;
export const DUPLICATE_OPTIONS_THRESHOLD = 0.75;

const PORTUGUESE_STOP_WORDS = new Set([
  'ainda', 'alem', 'algum', 'alguma', 'algumas', 'alguns', 'assim', 'cada', 'como',
  'com', 'contra', 'daquele', 'deste', 'disso', 'documento', 'entre', 'essa', 'esse',
  'esta', 'este', 'isso', 'mais', 'mesma', 'mesmo', 'nessa', 'neste', 'para', 'pela',
  'pelo', 'qual', 'quando', 'quanto', 'segundo', 'sobre', 'texto', 'uma', 'voce',
]);

function normalizedTokens(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !PORTUGUESE_STOP_WORDS.has(word));
}

function tokenSet(text: string): Set<string> {
  return new Set(normalizedTokens(text));
}

function containmentSimilarity(first: string, second: string): number {
  const firstWords = tokenSet(first);
  const secondWords = tokenSet(second);
  const denominator = Math.min(firstWords.size, secondWords.size);
  if (denominator === 0) return 0;
  let intersection = 0;
  firstWords.forEach((word) => {
    if (secondWords.has(word)) intersection += 1;
  });
  return intersection / denominator;
}

function wordBigrams(text: string): Set<string> {
  const tokens = normalizedTokens(text);
  return new Set(tokens.slice(0, -1).map((token, index) => `${token}:${tokens[index + 1]}`));
}

function diceBigramSimilarity(first: string, second: string): number {
  const ngrams1 = wordBigrams(first);
  const ngrams2 = wordBigrams(second);
  if (ngrams1.size === 0 || ngrams2.size === 0) return 0;
  let intersection = 0;
  ngrams1.forEach(ng => { if (ngrams2.has(ng)) intersection++; });
  return (2 * intersection) / (ngrams1.size + ngrams2.size);
}

// Novo: options overlap similarity
function optionsOverlapSimilarity(opcoes1: string[], opcoes2: string[]): number {
  const norm1 = opcoes1.map(o => o.replace(/^[A-E]\)\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase());
  const norm2 = opcoes2.map(o => o.replace(/^[A-E]\)\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase());
  
  let intersection = 0;
  norm1.forEach(o1 => { if (norm2.some(o2 => o2 === o1)) intersection++; });
  return intersection / Math.max(opcoes1.length, opcoes2.length);
}

function contentHash(text: string): string {
  return createHash('sha256')
    .update(text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ''))
    .digest('hex');
}

export function buildQuestionFingerprint(text: string, maxTerms = 10): string {
  return Array.from(new Set(normalizedTokens(text))).slice(0, maxTerms).join(' ');
}

function semanticallyRepeatsQuestion(first: Question, second: Question): boolean {
  const bigramSimilarity = diceBigramSimilarity(first.enunciado, second.enunciado);
  const containment = containmentSimilarity(first.enunciado, second.enunciado);
  return bigramSimilarity >= DUPLICATE_BIGRAM_THRESHOLD
    || containment >= DUPLICATE_CONTAINMENT_THRESHOLD
    || (containment >= 0.6 && optionsOverlapSimilarity(first.opcoes, second.opcoes) >= DUPLICATE_OPTIONS_THRESHOLD);
}

export function findDuplicateQuestionIds(questions: Question[]): number[] {
  const duplicates = new Set<number>();
  const ordered = [...questions].sort((a, b) => a.id - b.id);

  // Primeiro: hash exato de conteúdo normalizado
  const contentHashes = new Map<string, number>();
  for (const question of ordered) {
    const hash = contentHash(question.enunciado);
    if (contentHashes.has(hash)) {
      duplicates.add(question.id);
    } else {
      contentHashes.set(hash, question.id);
    }
  }

  // Similaridade local: Dice de bigramas + contenção de termos. Não usa IA nem API externa.
  for (let current = 0; current < ordered.length; current += 1) {
    if (duplicates.has(ordered[current].id)) continue;
    for (let previous = 0; previous < current; previous += 1) {
      if (duplicates.has(ordered[previous].id)) continue;
      if (semanticallyRepeatsQuestion(ordered[current], ordered[previous])) {
        duplicates.add(ordered[current].id);
        break;
      }
    }
  }

  return Array.from(duplicates).sort((a, b) => a - b);
}

function citedPageNumbers(text: string): number[] {
  return [...new Set([...text.matchAll(/\bp[aá]ginas?\s+(\d+(?:\s*(?:,|e|–|-)\s*\d+)*)/gi)]
    .flatMap((match) => [...match[1].matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?/g)].flatMap((entry) => {
      const first = Number(entry[1]);
      const last = Number(entry[2] ?? first);
      return last >= first && last - first <= 20
        ? Array.from({ length: last - first + 1 }, (_, index) => first + index)
        : [first, last];
    })))];
}

function removeCitationText(text: string): string {
  return text
    .replace(/(?:fonte[s]?(?:\s+verificada[s]?)?\s*:\s*)?\bp[aá]ginas?\s+\d+(?:\s*(?:,|e|–|-)\s*\d+)*/gi, '')
    .replace(/\(\s*\)|\[\s*\]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/\.{2,}/g, '.')
    .trim();
}

function sourceOverlap(question: Question, source: QuestionSource): number {
  const right = question.tipo === 'multipla_escolha'
    ? question.opcoes.find((option) => option.startsWith(question.resposta_correta + ')')) || ''
    : '';
  const correctTerms = normalizedTokens(right.replace(/^[A-E]\)\s*/, ''));
  const claim = tokenSet(correctTerms.join(' ') + ' ' + removeCitationText(question.justificativa));
  const sourceTerms = normalizedTokens(source.excerpt);
  const excerpt = new Set(sourceTerms);
  const matched = [...claim].filter((word) => excerpt.has(word)).length;
  const exactAnswer = correctTerms.length > 0 && sourceTerms.some((_, index) =>
    correctTerms.every((word, offset) => sourceTerms[index + offset] === word));
  return exactAnswer || matched >= 2 ? matched + (exactAnswer ? 2 : 0) : 0;
}

export function getQuestionGroundingIssues(question: Question): string[] {
  if (!question.sources?.length) return [];
  const pages = citedPageNumbers(question.justificativa);
  if (pages.some((page) => !question.sources?.some((source) => source.pageNumber === page))) {
    return ['página citada não pertence às fontes recuperadas'];
  }
  if (!pages.length) return ['justificativa sem trecho de apoio'];
  if (pages.some((page) => !question.sources?.some((source) => source.pageNumber === page && sourceOverlap(question, source) > 0))) {
    return ['baixo apoio lexical nas páginas citadas'];
  }
  return [];
}


// The retrieval chunk stays intact for prompting and repair. Only the persisted
// citation is bounded, and the same grounding check must pass on that excerpt.
function bestCitationWindow(question: Question, source: QuestionSource) {
  const excerpt = source.excerpt.trim();
  if (excerpt.length <= QUESTION_SOURCE_EXCERPT_MAX_LENGTH) {
    return { source: { ...source, excerpt }, score: sourceOverlap(question, { ...source, excerpt }) };
  }

  const words = Array.from(excerpt.matchAll(/\S+/g), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
  let best = { source, score: 0 };
  let right = 0;
  for (let left = 0; left < words.length; left += 1) {
    const start = words[left].start;
    right = Math.max(left, right);
    while (right < words.length && words[right].end - start <= QUESTION_SOURCE_EXCERPT_MAX_LENGTH) right += 1;
    if (right === left) continue;

    const window = { ...source, excerpt: excerpt.slice(start, words[right - 1].end) };
    const score = sourceOverlap(question, window);
    if (score > best.score || (score > 0 && score === best.score && window.excerpt.length > best.source.excerpt.length)) {
      best = { source: window, score };
    }
  }
  return best;
}

export function normalizeQuestionSourceCitation(question: Question): Question {
  if (!question.sources?.length) return { ...question, justificativa: removeCitationText(question.justificativa) };

  const candidates = question.sources
    .filter((source) => Number.isSafeInteger(source.pageNumber) && source.pageNumber > 0)
    .map((source) => bestCitationWindow(question, source))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.source.similarity - a.source.similarity);
  const explicitPages = citedPageNumbers(question.justificativa);
  const matching = explicitPages.flatMap((page) => {
    const candidate = candidates.find(({ source }) => source.pageNumber === page);
    return candidate ? [candidate.source] : [];
  });
  const selected = matching.length ? matching.slice(0, 3) : candidates.slice(0, 1).map(({ source }) => source);
  const explanation = removeCitationText(question.justificativa);
  if (!selected.length) return { ...question, justificativa: explanation };
  const pages = selected.map((source) => source.pageNumber);
  const citation = (pages.length === 1 ? 'Página ' : 'Páginas ') + pages.join(', ') + '.';
  const trimmed = explanation.slice(0, 1000 - citation.length - 2).trim().replace(/[;,:\s]+$/, '');
  const punctuation = trimmed && !/[.!?]$/.test(trimmed) ? '.' : '';
  return { ...question, sources: selected, justificativa: (trimmed + punctuation + ' ' + citation).trim() };
}

export function getQuestionQualityIssues(
  question: Question,
): string[] {
  const issues: string[] = [];
  const normalizedOptions = question.opcoes.map((option) => option
    .replace(/^[A-E]\)\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('pt-BR'));
  if (new Set(normalizedOptions).size !== normalizedOptions.length) {
    issues.push('alternativas duplicadas');
  }
  const correctOption = question.tipo === 'multipla_escolha'
    ? question.opcoes.find((option) => option.startsWith(`${question.resposta_correta})`))
    : question.opcoes.find((option) => option === question.resposta_correta);
  if (!correctOption) issues.push('alternativa correta ausente');
  return issues;
}

export async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const item = items[nextIndex];
        nextIndex += 1;
        await worker(item);
      }
    }),
  );
}


const REPAIR_ANGLES = [
  'aplicar a conclusão do trecho a uma situação concreta',
  'comparar dois métodos ou soluções',
  'interpretar um dado ou resultado específico',
  'explicar uma condição ou limitação',
  'identificar uma consequência prática',
  'justificar uma escolha metodológica',
  'avaliar uma evidência ou argumento',
  'relacionar dois conceitos distintos',
];

export function pickQuestionRepairGrounding(
  sources: NonNullable<Question['sources']>,
  pageWindow: { from: number; to: number },
  questionId: number,
  attempt: number,
  diversify = false,
) {
  const suitable = sources.filter((source) => source.excerpt.trim().length >= 70);
  const primary = suitable.filter((source) => source.pageNumber >= pageWindow.from && source.pageNumber <= pageWindow.to);
  const alternative = suitable.filter((source) => !primary.includes(source));
  const initial = primary.length ? primary : alternative;
  const offset = (questionId - 1) % Math.max(1, initial.length);
  const ordered = [...initial.slice(offset), ...initial.slice(0, offset), ...(primary.length ? alternative : [])];
  const pageFirst: QuestionSource[] = [];
  const remaining: QuestionSource[] = [];
  const seenPages = new Set<number>();
  const seenExcerpts = new Set<string>();
  for (const source of ordered) {
    if (diversify) {
      const excerpt = source.excerpt.trim();
      if (seenExcerpts.has(excerpt)) continue;
      seenExcerpts.add(excerpt);
    }
    if (diversify && seenPages.has(source.pageNumber)) remaining.push(source);
    else pageFirst.push(source);
    seenPages.add(source.pageNumber);
  }
  const repairs = [...pageFirst, ...remaining];
  return {
    anchor: repairs.length ? repairs[(attempt - 1) % repairs.length] : undefined,
    angle: REPAIR_ANGLES[(questionId - 1 + (attempt - 1) * 3) % REPAIR_ANGLES.length],
  };
}

interface QuestionGenerationPlan {
  count: number;
  batchSize: number;
  deadline: number;
  maxRepairAttempts?: number;
  now?: () => number;
  validate: (question: Question) => { question: Question; error?: string };
  generate: (request: {
    startId: number;
    count: number;
    attempt: number;
    accepted: Question[];
    rejected: string[];
    duplicateDetected: boolean;
  }) => Promise<Question[]>;
  onDuplicate?: (id: number) => void;
  onProgress?: (progress: {
    phase: 'generating' | 'deduplicating';
    completed: number;
    failed: number;
    attempt: number;
  }) => void | Promise<void>;
}

/** Only the first pass uses multi-question calls. Subsequent passes target missing IDs. */
export async function generateQuestionSet(options: QuestionGenerationPlan) {
  const now = options.now ?? Date.now;
  const ids = Array.from({ length: options.count }, (_, index) => index + 1);
  const accepted = new Map<number, Question>();
  const errors = new Map<number, string>();
  const duplicateIds = new Set<number>();
  const rejections = new Map<number, string[]>();
  const pending = () => ids.filter((id) => !accepted.has(id));

  async function request(startId: number, count: number, attempt: number) {
    if (now() >= options.deadline) return;
    const requestedIds = Array.from({ length: count }, (_, index) => index + startId);
    try {
      const questions = await options.generate({
        startId,
        count,
        attempt,
        accepted: [...accepted.values()],
        rejected: rejections.get(startId) ?? [],
        duplicateDetected: duplicateIds.has(startId),
      });
      for (const candidate of questions.sort((a, b) => a.id - b.id)) {
        if (!requestedIds.includes(candidate.id) || accepted.has(candidate.id)) continue;
        const { question, error } = options.validate(candidate);
        // Prefer already accepted questions regardless of ID ordering.
        const hash = contentHash(question.enunciado);
        if (error) {
          errors.set(question.id, error);
        } else if ([...accepted.values()].some((prior) => contentHash(prior.enunciado) === hash || semanticallyRepeatsQuestion(prior, question))) {
          errors.set(question.id, 'questão repetida');
          duplicateIds.add(question.id);
          options.onDuplicate?.(question.id);
        } else {
          accepted.set(question.id, question);
          errors.delete(question.id);
          continue;
        }
        rejections.set(question.id, [...new Set([...(rejections.get(question.id) ?? []), question.enunciado])]);
      }
      for (const id of requestedIds) {
        if (!accepted.has(id) && !errors.has(id)) errors.set(id, 'resposta sem a questão solicitada');
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Erro desconhecido';
      for (const id of requestedIds) if (!accepted.has(id)) errors.set(id, reason);
    }
  }

  for (let index = 0; index < ids.length && now() < options.deadline; index += options.batchSize) {
    const chunk = ids.slice(index, index + options.batchSize);
    await request(chunk[0], chunk.length, 1);
    await options.onProgress?.({ phase: 'generating', completed: accepted.size, failed: errors.size, attempt: 1 });
  }

  for (let repair = 1; repair <= (options.maxRepairAttempts ?? QUESTION_GENERATION_ATTEMPTS) && now() < options.deadline; repair++) {
    const missing = pending();
    if (!missing.length) break;
    const attempt = repair + 1;
    await options.onProgress?.({ phase: 'deduplicating', completed: accepted.size, failed: missing.length, attempt });
    await mapWithConcurrency(missing, QUESTION_GENERATION_CONCURRENCY, async (id) => {
      if (now() >= options.deadline) return;
      await request(id, 1, attempt);
      await options.onProgress?.({ phase: 'generating', completed: accepted.size, failed: pending().length, attempt });
    });
  }

  const missing = pending();
  for (const id of missing) {
    if (now() >= options.deadline) {
      errors.set(id, `GENERATION_DEADLINE_EXCEEDED${errors.has(id) ? `: ${errors.get(id)}` : ''}`);
    }
  }
  return { questions: [...accepted.values()].sort((a, b) => a.id - b.id), missing, failureReasons: errors };
}
