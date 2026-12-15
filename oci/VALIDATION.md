# Validação local de 15/12/2026

Base dev 9e07a32. Ambiente Windows Node 24.11.1, checkout temporário sem .env.local, Docker Desktop Linux x86_64 e dados sintéticos. Sem credenciais externas nem chamadas de negócio reais.

| Verificação | Resultado |
| --- | --- |
| npm ci, npm run build e Dockerfile | Passaram. Next 16.4.6. Build sem segredos emitiu aviso do cliente Upstash sem URL/token. Configuração privada disponível no runtime. |
| npm run lint, npx tsc --noEmit | Código de saída 0. |
| npm test | 182 passaram em 39 arquivos. Inclui isolamento Asaas, autenticação de cron e compatibilidade Redis. |
| node --test tests/production-bindings.node.mjs integrations/asaas-sandbox-relay/test.mjs | 6 passaram. |
| Chromium com next start e dados sintéticos | 51 passaram, 5 pulados. Checkout com login, dashboard de retomada, OCR Pro, cronômetro e retomada de quiz exigem outras fixtures ou credenciais. |
| Compose | Configurações normal e sandbox válidas. Os oito serviços normais subiram. App UID 1000, endpoint 200 e probe interno aprovados. |
| Supabase | Instalação limpa das 16 migrações, 22 tabelas com RLS, FKs e grants verificados. Busca pgvector com 384 dimensões, bucket privado, upload e download confirmados. |
| Limites e cron | Script Lua via SDK e SRH aceitou duas chamadas e negou a terceira. A rota de login retornou dez 401 e um 429. Cron com Bearer executou sem registros a excluir. Sem Bearer recebeu redirecionamento. |
| Backup e recuperação | pg_basebackup com WAL e pgconfig recuperou as 22 tabelas em outro volume. Verificação SQL passou. Chave RDB recuperada com AOF. Tar com xattrs recuperou o arquivo sintético em volume independente. |
| Nginx e scripts | nginx -t com certificado local, gateway em execução, bash -n, node --check e parsing YAML. Não houve emissão ACME. |
| ARM64 | Manifests Linux arm64 de todas as imagens base conferidos. Emulação ARM64 com Node 24 carregou ONNX Runtime, Sharp, Canvas e SWC. ONNX emitiu aviso de identificação de CPU emulada. Não houve build completo nativo ARM nem teste de desempenho na Ampere. |

No Playwright padrão em desenvolvimento, 30 passaram e 26 foram pulados. Um ensaio adicional com fixture em modo dev teve 18 sucessos e uma falha no alerta de sessão após 503. A mesma asserção passou no build de produção local. Para reproduzir os 51 casos, usar uma cópia temporária sem segredos. Criar apenas nela src/app/exemplo/fixture/page.tsx com o conteúdo abaixo. Em uma cópia de playwright.config.ts trocar npm run dev por npm run start. Rodar npm run build e E2E_BRAND_ROUTE_FIXTURE_PATH=/exemplo/fixture npx playwright test --config=playwright.prod.config.ts --workers=2. Nunca publicar a cópia com fixture.

```tsx
import { BrandRouteFixture } from '../../../../e2e/fixtures/brand-route-fixture'
export default async function Page({searchParams}:{searchParams:Promise<{panel:string}>}) {
  return <BrandRouteFixture panel={(await searchParams).panel}/>
}
```

Falhas detectadas e corrigidas durante os ensaios incluem encaminhamento de cron, resolução do gateway, acesso local para replicação física, leitura RDB com AOF e a diretiva Upstash allow-key-locking. OCI_REDIS_COMPAT=1 remove apenas essa diretiva e mapeia SHA1 para EVALSHA. A aplicação gerenciada segue com o cliente original.

No ensaio lógico, um pg_dump bruto do schema public encontrou conflitos de schema e privilégios padrão. A validação rejeitou os grants indevidos. Após tornar a criação do schema idempotente no dump de teste e reproduzir proprietários e ACLs com acl.sql, o inventário público coincidiu. O ensaio não incluiu dados gerenciados de Auth ou Storage. A rotina de migração usa o filtro da CLI Supabase e exige comparação com a origem. Não usar o dump bruto como procedimento de produção.

Faltam validação da exportação CLI e importação em clone real autorizado, compatibilidade de extensões e objetos, teste externo completo Restic, TLS público, systemd, GitHub Actions/SSH, alertas, teste das integrações com credenciais de teste e validação nativa ARM64. Não considerar a virada aprovada.
