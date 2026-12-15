import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { FREE_MONTHLY_QUIZ_LIMIT, getPlanMonthlyQuizLimit, isSubscriptionActive } from '@/lib/plans';

export const MONTHLY_QUIZ_LIMIT = FREE_MONTHLY_QUIZ_LIMIT;
const APP_TIMEZONE = process.env.APP_TIMEZONE || 'America/Fortaleza';
const DEV_USER_EMAIL = process.env.DEV_USER_EMAIL

export function getCurrentMonthKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  return `${year}-${month}`;
}

export function canGenerateThisMonth(currentCount: number): boolean {
  return Number.isInteger(currentCount) && currentCount >= 0 && currentCount < MONTHLY_QUIZ_LIMIT;
}

async function getUserMonthlyLimit(userId: string): Promise<number> {
  const subscription = await prisma.subscription.findUnique({ where: { userId } });
  return getPlanMonthlyQuizLimit(isSubscriptionActive(subscription) ? subscription!.planCode : 'FREE');
}

function isDevUser(userId: string, email?: string): boolean {
  if (DEV_USER_EMAIL && email && email.toLowerCase() === DEV_USER_EMAIL.toLowerCase()) return true;
  return false;
}

export type GenerationReservation = { id: string; monthKey: string; unlimited: boolean };
const GENERATION_LEASE_SECONDS = 15 * 60;

async function lockMonthlyUsage(tx: Prisma.TransactionClient, userId: string, monthKey: string) {
  // A single row serializes reservation and completion for this account/month.
  await tx.$executeRaw`
    INSERT INTO "MonthlyUsage" ("id", "userId", "monthKey", "count", "createdAt", "updatedAt")
    VALUES (${crypto.randomUUID()}, ${userId}, ${monthKey}, 0, NOW(), NOW())
    ON CONFLICT ("userId", "monthKey") DO UPDATE SET "count" = "MonthlyUsage"."count"
  `;
}

export async function reserveMonthlyGeneration(userId: string, userEmail?: string): Promise<GenerationReservation | null> {
  const monthKey = getCurrentMonthKey();
  const reservation = { id: crypto.randomUUID(), monthKey, unlimited: isDevUser(userId, userEmail) };
  if (reservation.unlimited) return reservation;
  const limit = await getUserMonthlyLimit(userId);
  return prisma.$transaction(async tx => {
    await lockMonthlyUsage(tx, userId, monthKey);
    await tx.$executeRaw`
      DELETE FROM "GenerationReservation" WHERE "userId" = ${userId} AND "expiresAt" <= clock_timestamp()
    `;
    const inserted = await tx.$executeRaw`
      INSERT INTO "GenerationReservation" ("id", "userId", "monthKey", "expiresAt")
      SELECT ${reservation.id}, ${userId}, ${monthKey},
        clock_timestamp() + make_interval(secs => ${GENERATION_LEASE_SECONDS}::int)
      WHERE (
        SELECT "count" FROM "MonthlyUsage" WHERE "userId" = ${userId} AND "monthKey" = ${monthKey}
      ) + (
        SELECT count(*) FROM "GenerationReservation" WHERE "userId" = ${userId}
          AND "monthKey" = ${monthKey} AND "expiresAt" > clock_timestamp()
      ) < ${limit}
    `;
    return inserted === 1 ? reservation : null;
  });
}

export async function releaseMonthlyGeneration(userId: string, reservation: GenerationReservation): Promise<void> {
  if (reservation.unlimited) return;
  await prisma.$executeRaw`
    DELETE FROM "GenerationReservation" WHERE "id" = ${reservation.id} AND "userId" = ${userId}
      AND "monthKey" = ${reservation.monthKey}
  `;
}

export async function saveReservedGeneration(userId: string, reservation: GenerationReservation, data: Prisma.SimuladoCreateInput | Prisma.SimuladoUncheckedCreateInput) {
  if (reservation.unlimited) return prisma.simulado.create({ data });
  return prisma.$transaction(async tx => {
    await lockMonthlyUsage(tx, userId, reservation.monthKey);
    const claimed = await tx.$executeRaw`
      DELETE FROM "GenerationReservation" WHERE "id" = ${reservation.id} AND "userId" = ${userId}
        AND "monthKey" = ${reservation.monthKey} AND "expiresAt" > clock_timestamp()
    `;
    if (claimed !== 1) throw new Error('GENERATION_RESERVATION_EXPIRED');
    const quiz = await tx.simulado.create({ data });
    await tx.monthlyUsage.update({
      where: { userId_monthKey: { userId, monthKey: reservation.monthKey } },
      data: { count: { increment: 1 } },
    });
    return quiz;
  });
}

export async function getMonthlyUsage(userId: string, userEmail?: string) {
  const monthKey = getCurrentMonthKey();
  if (isDevUser(userId, userEmail)) {
    return { used: 0, limit: null, remaining: null, unlimited: true, monthKey };
  }
  const usage = await prisma.monthlyUsage.findUnique({
    where: { userId_monthKey: { userId, monthKey } },
  });
  const limit = await getUserMonthlyLimit(userId);
  const used = usage?.count ?? 0;
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    unlimited: false,
    monthKey,
  };
}
