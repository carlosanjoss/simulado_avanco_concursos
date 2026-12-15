-- Dedicated passwords for internal services. Run only on first initialization.
\getenv restpass REST_PASSWORD
\getenv authpass AUTH_PASSWORD
\getenv storagepass STORAGE_PASSWORD
\getenv apppass APP_PASSWORD
ALTER ROLE authenticator PASSWORD :'restpass';
ALTER ROLE supabase_auth_admin PASSWORD :'authpass';
ALTER ROLE supabase_storage_admin PASSWORD :'storagepass';
CREATE ROLE avanco_app LOGIN BYPASSRLS PASSWORD :'apppass';
GRANT CONNECT ON DATABASE postgres TO avanco_app;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
