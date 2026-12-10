import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getProviderConfiguration } from '@/lib/ai-providers';
import { isEmailConfigured } from '@/lib/email';
import { isNuvemshopConfigured } from '@/lib/nuvemshop';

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
  checks.billing = isNuvemshopConfigured();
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

  const allHealthy = Object.values(checks).every(v => v);

  return NextResponse.json({
    status: allHealthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks,
  }, { status: allHealthy ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
