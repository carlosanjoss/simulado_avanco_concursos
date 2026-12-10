import path from 'node:path';
import {
  env,
  pipeline,
  type FeatureExtractionPipeline,
} from '@huggingface/transformers';

import { chunkPdfText, EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '@/lib/embedding-text';
export { chunkPdfText, EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, MAX_EMBEDDING_CHUNKS } from '@/lib/embedding-text';

const BATCH_SIZE = 16;
const MAX_CONTEXT_LENGTH = 32_000;

export interface VectorizedChunk {
  index: number;
  content: string;
  embedding: number[];
}

export interface VectorizedPdf {
  chunks: VectorizedChunk[];
  contextText: string;
  model: string;
  dimensions: number;
}

declare global {
  var miniLmExtractorPromise: Promise<FeatureExtractionPipeline> | undefined;
}

env.cacheDir = process.env.VERCEL
  ? path.join('/tmp', 'avanco-transformers')
  : path.join(process.cwd(), '.cache', 'transformers');
env.allowRemoteModels = true;
env.useFSCache = true;

function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!global.miniLmExtractorPromise) {
    const createFeatureExtractor = pipeline as unknown as (
      task: 'feature-extraction',
      model: string,
      options: { device: 'cpu'; dtype: 'q8' }
    ) => Promise<FeatureExtractionPipeline>;

    global.miniLmExtractorPromise = createFeatureExtractor(
      'feature-extraction',
      EMBEDDING_MODEL,
      {
        device: 'cpu',
        dtype: 'q8',
      }
    );
  }

  return global.miniLmExtractorPromise;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const extractor = await getExtractor();
  const embeddings: number[][] = [];

  for (let index = 0; index < texts.length; index += BATCH_SIZE) {
    const batch = texts.slice(index, index + BATCH_SIZE);
    const output = await extractor(batch, {
      pooling: 'mean',
      normalize: true,
    });
    embeddings.push(...(output.tolist() as number[][]));
  }

  return embeddings;
}

function dotProduct(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let total = 0;
  for (let index = 0; index < length; index += 1) {
    total += a[index] * b[index];
  }
  return total;
}

function buildContext(
  chunks: VectorizedChunk[],
  queryEmbedding: number[]
): string {
  const fullText = chunks.map((chunk) => chunk.content).join('\n\n');
  if (fullText.length <= MAX_CONTEXT_LENGTH) return fullText;

  const ranked = chunks
    .map((chunk) => ({
      ...chunk,
      similarity: dotProduct(chunk.embedding, queryEmbedding),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 12);
  const diverse = Array.from({ length: Math.min(6, chunks.length) }, (_, index) =>
    chunks[Math.floor((index * (chunks.length - 1)) / Math.max(1, Math.min(6, chunks.length) - 1))]
  );
  const selected = Array.from(new Map([...ranked, ...diverse].map((chunk) => [chunk.index, chunk])).values())
    .sort((a, b) => a.index - b.index);

  return selected
    .map((chunk) => chunk.content)
    .join('\n\n')
    .slice(0, MAX_CONTEXT_LENGTH);
}

export async function vectorizePdfText(
  text: string,
  focus?: string | null
): Promise<VectorizedPdf> {
  const contents = chunkPdfText(text);
  if (contents.length === 0) {
    throw new Error('Não foi possível criar trechos para vetorização do PDF');
  }

  const embeddings = await embedTexts(contents);
  const query = focus?.trim() || 'principais conceitos, fatos e argumentos do documento';
  const [queryEmbedding] = await embedTexts([query]);

  const chunks = contents.map((content, index) => ({
    index,
    content,
    embedding: embeddings[index],
  }));

  return {
    chunks,
    contextText: buildContext(chunks, queryEmbedding),
    model: EMBEDDING_MODEL,
    dimensions: EMBEDDING_DIMENSIONS,
  };
}
