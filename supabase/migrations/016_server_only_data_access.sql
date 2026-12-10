-- Browser sessions use the application API; app tables and vector RPC are server-only.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'AdminAuditLog', 'AuditLog', 'AuthToken', 'ExamNotice', 'MonthlyUsage',
    'PaymentEvent', 'PendingInvite', 'QuestionBankEntry', 'QuestionFeedback',
    'QuestionVersion', 'ReviewCard', 'Simulado', 'SimuladoMaterial',
    'StudyPlanProgress', 'StudyPlanSettings', 'Subscription', 'Tentativa',
    'User', 'simulado_batches', 'simulado_chunks', 'simulado_documents',
    'simulado_ocr_pages'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', table_name);
  end loop;
  if to_regclass('public._avanco_migrations') is not null then
    alter table public._avanco_migrations enable row level security;
    revoke all on table public._avanco_migrations from public, anon, authenticated, service_role;
  end if;
end $$;

grant usage on schema public, extensions to service_role;
revoke all on sequence public.simulado_chunks_id_seq from public, anon, authenticated;
grant usage, select on sequence public.simulado_chunks_id_seq to service_role;
revoke all on function public.match_simulado_chunks(extensions.vector, double precision, integer, uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.match_simulado_chunks(extensions.vector, double precision, integer, uuid, text, integer, integer)
  to service_role;
revoke all on function public.delete_expired_simulado_documents() from public, anon, authenticated;
grant execute on function public.delete_expired_simulado_documents() to service_role;
