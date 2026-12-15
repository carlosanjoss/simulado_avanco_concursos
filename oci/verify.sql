-- Detect orphans even when replica mode skipped FK triggers during import.
DO $$
DECLARE fk record; orphan boolean;
BEGIN
  FOR fk IN
    SELECT c.conname, c.conrelid::regclass child, c.confrelid::regclass parent,
      string_agg(format('s.%I IS NOT NULL',a.attname),' AND ') required,
      string_agg(format('s.%I = t.%I',a.attname,b.attname),' AND ') pairs
    FROM pg_constraint c
    CROSS JOIN LATERAL unnest(c.conkey,c.confkey) AS k(src,dst)
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.src
    JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attnum=k.dst
    WHERE c.contype='f' AND c.connamespace IN ('public'::regnamespace,'auth'::regnamespace,'storage'::regnamespace)
    GROUP BY c.oid
  LOOP
    EXECUTE format('SELECT EXISTS(SELECT FROM %s s WHERE %s AND NOT EXISTS (SELECT FROM %s t WHERE %s))',
      fk.child,fk.required,fk.parent,fk.pairs) INTO orphan;
    IF orphan THEN RAISE EXCEPTION 'Invalid FK %',fk.conname; END IF;
  END LOOP;
  IF has_table_privilege('anon','public."User"','SELECT')
    OR has_table_privilege('authenticated','public."User"','SELECT')
    OR NOT has_function_privilege('service_role','public.delete_expired_simulado_documents()','EXECUTE')
    OR EXISTS (SELECT FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity)
  THEN RAISE EXCEPTION 'Review RLS and grants'; END IF;
END $$;
