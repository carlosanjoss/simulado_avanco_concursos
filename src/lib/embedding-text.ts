export const EMBEDDING_MODEL =
  process.env.EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2';
export const EMBEDDING_DIMENSIONS = 384;

const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 150;
export const MAX_EMBEDDING_CHUNKS = 1_600;
export function chunkPdfText(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + CHUNK_SIZE, normalized.length);

    if (end < normalized.length) {
      const lastSentence = normalized.lastIndexOf('. ', end);
      if (lastSentence > start + CHUNK_SIZE / 2) {
        end = lastSentence + 1;
      }
    }

    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }

  if (chunks.length <= MAX_EMBEDDING_CHUNKS) return chunks;

  // Preserve coverage from the first through the last page instead of silently
  // discarding the end of long documents.
  return Array.from({ length: MAX_EMBEDDING_CHUNKS }, (_, index) =>
    chunks[Math.floor((index * (chunks.length - 1)) / (MAX_EMBEDDING_CHUNKS - 1))]
  );
}

