import { describe, expect, it, vi } from 'vitest';
import { releaseMonthlyGeneration, reserveMonthlyGeneration, saveReservedGeneration } from '@/lib/usage-limit';

const mocks = vi.hoisted(() => ({
  sql: vi.fn(), save: vi.fn(), increment: vi.fn(), release: vi.fn(), transaction: vi.fn(), sub: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { $transaction: mocks.transaction, $executeRaw: mocks.release, subscription: { findUnique: mocks.sub } },
}));

describe('generation reservation lifecycle', () => {
  const tx = { $executeRaw: mocks.sql, simulado: { create: mocks.save }, monthlyUsage: { update: mocks.increment } };
  const data = { userId: 'account', titulo: 'Simulado', totalQuestoes: 10, pdfNome: 'teste.pdf', pdfHash: 'ficticio', questoesJson: '[]' };

  it('requires an unexpired isolated lease and commits usage only with the saved quiz', async () => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (work) => work(tx));
    mocks.sub.mockResolvedValue(null);
    mocks.sql.mockResolvedValueOnce(1).mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    const lease = await reserveMonthlyGeneration('account');
    expect(lease).toMatchObject({ id: expect.any(String), unlimited: false });
    expect(mocks.sql.mock.calls[2]).toContain(2);
    expect(mocks.increment).not.toHaveBeenCalled();
    mocks.sql.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    mocks.save.mockResolvedValueOnce({ id: 'simulado' });
    expect(await saveReservedGeneration('account', lease!, data)).toEqual({ id: 'simulado' });
    expect(mocks.sql.mock.calls[4]).toContain(lease!.id);
    expect(mocks.increment).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.invocationCallOrder[0]).toBeLessThan(mocks.increment.mock.invocationCallOrder[0]);
  });

  it('does not charge or write a quiz without a valid lease; release is bound to the reservation ID', async () => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (work) => work(tx));
    mocks.sql.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    const lease = { id: 'expired', monthKey: '2026-12', unlimited: false };
    await expect(saveReservedGeneration('account', lease, data)).rejects.toThrow('GENERATION_RESERVATION_EXPIRED');
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.increment).not.toHaveBeenCalled();
    await releaseMonthlyGeneration('account', lease);
    expect(mocks.release.mock.calls[0].slice(1)).toEqual(['expired', 'account', '2026-12']);
  });
});
