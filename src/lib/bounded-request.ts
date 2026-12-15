export const PDF_FORM_BYTES = 20 * 1024 * 1024 + 64 * 1024;
export const PDF_BATCH_JSON_BYTES = 3 * 1024 * 1024;
export const PDF_META_JSON_BYTES = 4096;

export class BodyLimitError extends Error {}

export async function readBoundedBody(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
    void request.body?.cancel().catch(() => undefined);
    throw new BodyLimitError();
  }
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const blocks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => undefined);
        throw new BodyLimitError();
      }
      blocks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const block of blocks) {
    bytes.set(block, offset);
    offset += block.byteLength;
  }
  return bytes;
}

export async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown> {
  const bytes = await readBoundedBody(request, maxBytes);
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { return null; }
}

export async function readBoundedForm(request: Request): Promise<FormData | null> {
  const bytes = await readBoundedBody(request, PDF_FORM_BYTES);
  try { return await new Response(bytes, { headers: { 'content-type': request.headers.get('content-type') || '' } }).formData(); }
  catch { return null; }
}

