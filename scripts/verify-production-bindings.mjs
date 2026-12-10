import { pathToFileURL } from 'node:url';

const productionProject = 'ytbyklrpopkwqpttcgap';

function matchesUrl(value, predicate) {
  try { return predicate(new URL(value)); } catch { return false; }
}

export function verifyProductionBindings(env) {
  if (env.VERCEL_ENV !== 'production') return;
  const invalid = [];
  function check(condition, name) {
    if (!condition) invalid.push(name);
  }
  for (const name of ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL']) {
    check(matchesUrl(env[name], url => url.protocol === 'https:'
      && url.hostname === `${productionProject}.supabase.co`), name);
  }
  for (const name of ['DATABASE_URL', 'DIRECT_URL']) {
    check(matchesUrl(env[name], url => ['postgresql:', 'postgres:'].includes(url.protocol)
      && url.pathname === '/postgres'
      && (url.hostname === `db.${productionProject}.supabase.co`
        || (url.hostname.endsWith('.pooler.supabase.com') && decodeURIComponent(url.username).endsWith(`.${productionProject}`)))), name);
  }
  check((env.JWT_SECRET || '').length >= 32, 'JWT_SECRET');
  check(Boolean(env.SUPABASE_SECRET_KEY?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim()), 'Supabase server key');
  for (const name of ['OPENROUTER_API_KEY', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN',
    'CRON_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM']) {
    check(Boolean(env[name]?.trim()), name);
  }
  check(env.ASAAS_SANDBOX_ENABLED !== '1', 'ASAAS_SANDBOX_ENABLED');
  if (invalid.length) throw new Error('Production bindings rejected: ' + invalid.join(', '));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  verifyProductionBindings(process.env);
  if (process.env.VERCEL_ENV === 'production') {
    console.log('Production bindings verified without connecting to the database.');
  }
}
