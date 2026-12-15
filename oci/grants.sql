-- Server-only Prisma login, restricted to the application tables from migration 016.
GRANT USAGE ON SCHEMA public, extensions TO avanco_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public."AdminAuditLog", public."AuditLog", public."AuthToken", public."ExamNotice",
  public."MonthlyUsage", public."PaymentEvent", public."PendingInvite", public."QuestionBankEntry",
  public."QuestionFeedback", public."QuestionVersion", public."ReviewCard", public."Simulado",
  public."SimuladoMaterial", public."StudyPlanProgress", public."StudyPlanSettings",
  public."Subscription", public."Tentativa", public."User", public.simulado_batches,
  public.simulado_chunks, public.simulado_documents, public.simulado_ocr_pages TO avanco_app;
GRANT USAGE, SELECT ON SEQUENCE public.simulado_chunks_id_seq TO avanco_app;
NOTIFY pgrst, 'reload schema';
