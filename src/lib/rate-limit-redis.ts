import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { compatibleRedis } from './oci-redis.mjs';

export const redis = compatibleRedis(new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
}));

export const ipRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(500, '1 m'),
  analytics: true,
  prefix: 'ratelimit:ip',
});

export const pdfRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(200, '5 m'),
  analytics: true,
  prefix: 'ratelimit:pdf',
  timeout: 0,
});

// Removido generationRateLimit baseado em IP - uso mensal é por usuário (usage-limit.ts)

export const pdfMetadataRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(40, '5 m'),
  prefix: 'ratelimit:pdf-metadata',
  timeout: 0,
});

export async function checkRateLimit(
  limiter: Ratelimit,
  identifier: string
): Promise<{ allowed: boolean; remaining: number; reset: number }> {
  const { success, limit, remaining, reset } = await limiter.limit(identifier);
  return {
    allowed: success,
    remaining,
    reset,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const cfConnectingIp = request.headers.get('cf-connecting-ip');
  
  return cfConnectingIp || realIp || forwarded?.split(',')[0]?.trim() || 'unknown';
}
