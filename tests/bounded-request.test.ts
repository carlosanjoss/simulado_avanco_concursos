
import { describe, expect, it } from 'vitest';
import { BodyLimitError, readBoundedBody, readBoundedJson } from '@/lib/bounded-request';

function streamRequest(blocks: string[]) {
  return new Request('http://localhost/fixture', {
    method: 'POST',
    body: new ReadableStream({
      start(controller) {
        for (const block of blocks) controller.enqueue(new TextEncoder().encode(block));
        controller.close();
      },
    }),
    duplex: 'half',
  } as RequestInit);
}

describe('bounded request body', () => {
  it('accepts the inclusive byte boundary across individual chunks', async () => {
    const value = await readBoundedBody(streamRequest(['a', 'ç']), 3);
    expect(new TextDecoder().decode(value)).toBe('aç');
  });
  it('enforces the actual bytes even with no Content-Length', async () => {
    await expect(readBoundedBody(streamRequest(['a', 'ç']), 2)).rejects.toBeInstanceOf(BodyLimitError);
  });
  it('checks declared size before parsing', async () => {
    const request = new Request('http://localhost/fixture', { method: 'POST', headers: { 'content-length': '12' }, body: '{}' });
    await expect(readBoundedJson(request, 3)).rejects.toBeInstanceOf(BodyLimitError);
  });
  it('returns null for normal incomplete JSON', async () => {
    expect(await readBoundedJson(streamRequest(['{']), 3)).toBeNull();
  });
});
