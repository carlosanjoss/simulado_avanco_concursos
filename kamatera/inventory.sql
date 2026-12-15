\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL timezone = 'UTC';
SELECT format('SELECT %L, count(*) FROM %I.%I;', schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname='public'
   OR (schemaname='auth' AND tablename IN ('users','identities'))
   OR (schemaname='storage' AND tablename IN ('objects','buckets'))
ORDER BY schemaname, tablename
\gexec
SELECT 'rls', c.relname,c.relrowsecurity,c.relforcerowsecurity
FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' ORDER BY 2;
SELECT 'policy',schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname IN ('public','storage') ORDER BY 2,3,4;
SELECT 'grant',table_name,grantee,privilege_type,is_grantable
FROM information_schema.table_privileges
WHERE table_schema='public' AND grantee <> 'avanco_app' ORDER BY 2,3,4;
SELECT 'constraint', conrelid::regclass,conname,pg_get_constraintdef(oid),convalidated
FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY conname,conrelid::regclass::text;
SELECT format('SELECT %L, bit_xor((''x'' || md5(to_jsonb(t)::text))::bit(128)) FROM public.%I t;',
              'checksum.' || tablename, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SELECT 'access',has_table_privilege('anon','public."User"','SELECT'),
has_table_privilege('authenticated','public."User"','SELECT'),
has_function_privilege('service_role','public.delete_expired_simulado_documents()','EXECUTE');
COMMIT;
