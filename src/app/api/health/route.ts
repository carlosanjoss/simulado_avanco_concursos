import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getProviderConfiguration } from '@/lib/ai-providers';
import { isEmailConfigured } from '@/lib/email';
import { getAsaasSandboxConfig } from '@/lib/asaas-sandbox';

export const dynamic = 'force-dynamic';

export async function GET() {
  const checks = {
    database: false,
    supabase: false,
    auth: false,
    openrouter: false,
    email: false,
    billing: false,
    monitoring: false,
  };

  // Test database connection
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = true;
  } catch {
    checks.database = false;
  }

  checks.email = isEmailConfigured();
  checks.billing = Boolean(getAsaasSandboxConfig());
  checks.monitoring = Boolean(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN);

  // Test Supabase connection
  try {
    // Just check if env vars are configured, don't actually connect during build
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
    if (supabaseUrl && supabaseKey && !supabaseUrl.includes('placeholder')) {
      checks.supabase = true;
    }
  } catch {
    checks.supabase = false;
  }

  // Test custom auth (JWT secret configured)
  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (jwtSecret && jwtSecret.length >= 32) {
      checks.auth = true;
    }
  } catch {
    checks.auth = false;
  }

  // Test OpenRouter
  try {
    const providers = getProviderConfiguration();
    const openrouter = providers.find(p => p.id === 'openrouter');
    if (openrouter?.configured) {
      checks.openrouter = true;
    }
  } catch {
    checks.openrouter = false;
  }

  // Public sales are disabled in this release. The sandbox pilot and
  // monitoring are visible checks, but are not required to use the free plan.
  const requiredChecks = ['database', 'supabase', 'auth', 'openrouter', 'email'] as const;
  const missingRequired = requiredChecks.filter(key => !checks[key]);
  const allHealthy = missingRequired.length === 0;

  return NextResponse.json({
    status: allHealthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks,
    billingMode: checks.billing ? 'asaas-sandbox' : 'disabled',
    missingRequired,
  }, { status: allHealthy ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
