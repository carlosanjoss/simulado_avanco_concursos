-- Capture effective object ACLs, including absent grants, independently of
-- target Supabase default privileges. Exclude extension-owned objects.
\set ON_ERROR_STOP on
SET search_path = pg_catalog;
WITH objects AS (
  SELECT CASE WHEN c.relkind='S' THEN 'SEQUENCE' ELSE 'TABLE' END AS kind,
    c.oid::regclass::text AS obj,c.relowner AS owner_id,
    coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 's'::"char" ELSE 'r'::"char" END,c.relowner)) acl
  FROM pg_class c
  WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p','v','m','S','f')
    AND NOT EXISTS (SELECT FROM pg_depend WHERE classid='pg_class'::regclass AND objid=c.oid AND deptype='e')
  UNION ALL
  SELECT 'FUNCTION',p.oid::regprocedure::text,p.proowner,coalesce(p.proacl,acldefault('f',p.proowner))
  FROM pg_proc p
  WHERE p.pronamespace='public'::regnamespace AND p.prokind='f'
    AND NOT EXISTS (SELECT FROM pg_depend WHERE classid='pg_proc'::regclass AND objid=p.oid AND deptype='e')
)
SELECT format('ALTER %s %s OWNER TO %I;%sREVOKE ALL ON %s %s FROM PUBLIC, anon, authenticated, service_role, postgres, supabase_admin;%s%s',
  kind,obj,pg_get_userbyid(owner_id),chr(10),kind,obj,chr(10),
  coalesce((SELECT string_agg(format('GRANT %s ON %s %s TO %s%s;',privilege_type,kind,obj,
    CASE WHEN grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grantee)) END,
    CASE WHEN is_grantable THEN ' WITH GRANT OPTION' ELSE '' END),chr(10) ORDER BY grantee,privilege_type)
    FROM aclexplode(acl)), ''))
FROM objects ORDER BY (kind='SEQUENCE'),kind,obj;
