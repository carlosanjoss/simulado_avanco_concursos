import 'server-only'
import { prisma } from '@/lib/prisma'

export async function assertAsaasLedgerProtected() {
  const rows = await prisma.$queryRaw<{ protected: boolean }[]>`
    SELECT count(*) = 2 AND coalesce(bool_and(c.relrowsecurity
      AND NOT EXISTS (
        SELECT 1 FROM pg_roles r
        WHERE r.rolname IN ('anon', 'authenticated')
          AND has_table_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
      )
      AND NOT EXISTS (
        SELECT 1 FROM aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a WHERE a.grantee = 0
      )), false) AS protected
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN ('PaymentEvent', 'Subscription')
  `
  if (rows[0]?.protected !== true) throw new Error('ASAAS_SANDBOX_LEDGER_NOT_PROTECTED')
}
