import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyProductionBindings } from '../scripts/verify-production-bindings.mjs';

const ref = 'sxwlyzthektulbrsmydx';
const env = {
  VERCEL_ENV: 'production',
  SUPABASE_URL: `https://${ref}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
  DATABASE_URL: `postgresql://postgres.${ref}:synthetic@region.pooler.supabase.com/postgres`,
  DIRECT_URL: `postgresql://postgres:synthetic@db.${ref}.supabase.co/postgres`,
  JWT_SECRET: 'x'.repeat(32),
  SUPABASE_SECRET_KEY: 'synthetic',
  OPENROUTER_API_KEY: 'synthetic',
  UPSTASH_REDIS_REST_URL: 'https://redis.example.test',
  UPSTASH_REDIS_REST_TOKEN: 'synthetic',
  CRON_SECRET: 'synthetic',
  RESEND_API_KEY: 'synthetic',
  EMAIL_FROM: 'teste@example.test',
};
test('accepts matching production bindings', () => assert.doesNotThrow(() => verifyProductionBindings(env)));
test('does not apply production bindings to Preview', () => assert.doesNotThrow(() => verifyProductionBindings({ VERCEL_ENV: 'preview', ASAAS_SANDBOX_ENABLED: '1' })));
test('rejects staging Supabase and malformed URLs without exposing input', () => {
  assert.throws(() => verifyProductionBindings({
    ...env, SUPABASE_URL: 'https://homologation.supabase.co',
    DATABASE_URL: 'postgresql://postgres.wrong:sensitive-placeholder@region.pooler.supabase.com/postgres',
    DIRECT_URL: 'malformed-sensitive-placeholder',
  }), error => /SUPABASE_URL.*DATABASE_URL.*DIRECT_URL/.test(error.message) && !error.message.includes('placeholder'));
});
test('requires a production sender and forbids sandbox activation', () => {
  assert.throws(() => verifyProductionBindings({ ...env, RESEND_API_KEY: ' ', EMAIL_FROM: '', ASAAS_SANDBOX_ENABLED: '1' }),
    /RESEND_API_KEY.*EMAIL_FROM.*ASAAS_SANDBOX_ENABLED/);
});

test('rejects old production and homologation databases for the fresh launch', () => {
  for (const wrong of ['ytbyklrpopkwqpttcgap', 'xgcktasesgsdederinjp']) {
    const supplied = Object.fromEntries(Object.entries(env).map(([k, v]) => [k, v.replaceAll(ref, wrong)]));
    assert.throws(() => verifyProductionBindings(supplied), /SUPABASE_URL.*DATABASE_URL.*DIRECT_URL/);
  }
});
