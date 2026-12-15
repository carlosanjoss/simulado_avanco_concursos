# Avanço Simulados | Kamatera

Branch `dev-kamatera`, base `9e07a32`. Este roteiro usa uma VM dedicada **de homologação**. A produção continua na origem. Não há provisionamento, mudança de DNS de produção, registro de webhooks nem desligamento de serviços nestes scripts.

## Topologia e auditoria

| Componente atual | Destino e invariantes |
| --- | --- |
| Vercel, Next 16.4.6, proxy, streaming e cron de vercel.json | Node 24 Debian glibc em Ubuntu AMD64, next start, Nginx do host e systemd às 04 UTC. Os arquivos Vercel e suas validações originais permanecem. |
| Prisma PostgreSQL | Conexão direta privada a db:5432 sem pooler. Login avanco_app com BYPASSRLS para operações de servidor nas tabelas de 016, sem senha administrativa na aplicação. Manter autorização e isolamento entre usuários na API. |
| Supabase | PostgreSQL 17 com vector, Auth, PostgREST e Storage oficiais, gateway interno Nginx em http://gateway. Recorte dos serviços necessários, sem Studio, Realtime, Edge Functions ou Supavisor. O frontend não recebe chave privilegiada. |
| Login | User, AuthToken, hashes bcrypt, tokenVersion, permissões e JWT próprios. GoTrue é privado, cadastro direto desabilitado. A rota de cadastro da aplicação continua a mesma. |
| PDF, OCR e vetores | Worker PDF.js copiado no build, OCR e lotes existentes, inferência ONNX CPU no servidor e cache persistente de modelos. Nenhuma fila adicional. A imagem contém node_modules nativos completos, sem depender do trace x64 do deploy Vercel. |
| Upstash | Redis 7.4 com AOF e ponte HTTP SRH privada para os mesmos SDKs, scripts Lua e janelas. Não há registros de negócio no Redis segundo o código. Os contadores da origem não são importados automaticamente. Planejar a transição fora de picos e considerar a janela maior de 15 minutos. |
| Integrações | OpenRouter, Resend ou SMTP, Sentry, Nuvemshop e Asaas mantidos. A versão de origem tem vendas públicas desativadas e piloto Asaas apenas em sandbox. |

Volumes pg, pgconfig (inclui chave de criptografia), objects, redis e models ficam no disco Docker. Reservar espaço para imagens, dados, WAL, cache e ao menos uma cópia integral temporária. A VM única é ponto de falha. Dimensionar com carga real de OCR, inferência e build. Mínimo de planejamento para homologação leve com build local: 4 vCPUs x86_64, 8 GiB RAM e SSD de 80 GB livres. Para cargas simultâneas de PDF/OCR começar com 16 GiB e 160 GB. Validar com dados reais. Não contratar recursos automaticamente.

## Ubuntu 24.04 LTS AMD64

VM dedicada nova, DNS de homologação independente e chave SSH. Configurar firewall no provedor e no host antes de publicar. Permitir 22 apenas de IPs administrativos e do runner autorizado, 80/443 ao público. Não interromper a sessão atual até confirmar uma segunda conexão. Docker é equivalente a root. Manter a VM atualizada e as credenciais do deploy restritas.

```bash
sudo apt update
sudo apt install -y git openssh-client
sudo adduser --disabled-password --gecos '' avanco
sudo install -d -m 750 -o avanco -g avanco /opt/avanco
# Configurar deploy key GitHub somente leitura e validar o host GitHub para avanco
sudo -u avanco -H git clone --single-branch --branch dev-kamatera git@github.com:carlosanjoss/simulado_avanco_concursos.git /opt/avanco
cd /opt/avanco
sudo bash kamatera/install.sh
sudo -iu avanco
cd /opt/avanco
```

O instalador valida plataforma, instala Docker, Compose, Nginx, Certbot, Restic e timers sem ativá-los. Também executa kamatera/init.py se os arquivos estiverem ausentes. Use install.sh recovery para preparar um destino de recuperação sem gerar segredos. Executar o gerador apenas uma vez, antes de criar volumes. Usar editor seguro nos dois arquivos 0600 ignorados. Guardar cópia no cofre externo. Rodar de /opt/avanco como avanco, exceto os passos de root. Não usar `set -x`, não imprimir `docker compose config` sem -q nem compartilhar logs com tokens.

- `kamatera/.env` contém DOMAIN (FQDN sem esquema/porta), RELEASE e segredos aleatórios separados. Ajustar DOMAIN antes do build. NEXT_PUBLIC_SUPPORT_EMAIL, NEXT_PUBLIC_PRIVACY_EMAIL e NEXT_PUBLIC_SENTRY_DSN opcionais também aqui. Rebuild após qualquer mudança pública. JWT_SECRET é da aplicação. Em homologação usar um novo. Para preservar sessões na virada usar o original de forma segura, respeitando domínio, cookie e validade. SB_JWT assina anon e service_role por 365 dias. Programar rotação antes de 330 dias, regenerar o par com a função token de init.py em ambiente protegido e recriar serviços coordenadamente. Senhas já gravadas no PostgreSQL exigem ALTER ROLE sincronizado.
- `kamatera/app.env` é literal, sem aspas ou interpolação. Preencher OPENROUTER_API_KEY, RESEND_API_KEY e EMAIL_FROM verificado. Preservar OPENROUTER_MODEL, EMBEDDING_MODEL (384 dimensões, mesmo modelo), APP_TIMEZONE, MAX_OCR_PAGES_PER_DOCUMENT, PRO_MONTHLY_QUIZ_LIMIT, SENTRY_DSN e NUVEMSHOP_* conforme origem. SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS têm precedência sobre Resend. Não importar .env.local inteiro, VERCEL*, URLs gerenciadas, SUPABASE_SECRET_KEY, acessos administrativos ou credenciais reais de produção em testes. Usar destinatários controlados e projetos de teste. Não chamar APIs pagas sem autorização.
- Asaas permanece desligado no stack normal. **Somente em outra VM limpa, com dados fictícios**, usar `export COMPOSE_FILE=compose.yaml:kamatera/sandbox.yaml` em toda a sessão antes de subir qualquer serviço. Confirmar projeto avanco-sandbox e volumes independentes. Não aplicar o override a uma base migrada. Preencher ASAAS_SANDBOX_ENABLED=1, ASAAS_API_KEY de homologação, ASAAS_SANDBOX_WEBHOOK_TOKEN distinto, ASAAS_SANDBOX_USER_ID sintético, ASAAS_SANDBOX_PRICE_CENTS=2490 e ASAAS_SANDBOX_APP_ORIGIN=https://mesmo-dominio-de-teste. Testar /api/webhooks/asaas com sandbox e idempotência conforme docs/asaas-sandbox.md. Nunca redirecionar cobranças reais.

```bash
bash kamatera/dc config -q
bash kamatera/dc pull db auth storage rest gateway redis srh
bash kamatera/dc up -d --wait gateway srh

# Só iniciar o deploy após a carga abaixo
```

## Carga inicial

Escolher apenas uma opção por conjunto de volumes. Nunca usar db push, reset, down -v ou aplicar a sequência histórica em uma base restaurada.

**A. Ensaio sintético vazio**. Apenas em projeto novo e sem dados, com pipefail.

```bash
set -eo pipefail
cat supabase/migrations/*.sql kamatera/grants.sql kamatera/verify.sql | bash kamatera/dc exec -T db psql -U postgres -d postgres -X -1 -v ON_ERROR_STOP=1 -f -
```

**B. Cópia autorizada do Supabase gerenciado**. Antes de extrair, confirmar que Prisma e Supabase apontam para o mesmo banco e que o esquema corresponde a 016. Inventariar extensões, schemas adicionais, roles, funções SECURITY DEFINER, sequências, jobs pg_cron, Auth, SSO, Vault, políticas e buckets. Não transportar agendamentos nem integrações ativas inadvertidamente. Se houver duas bases, extensões incompatíveis ou mudanças paralelas, bloquear a virada e reconciliar antes. Para ensaio usar clone autorizado e anonimizado. A extração faz leituras pesadas. As três exportações não compartilham snapshot. A carga definitiva exige janela autorizada sem escritas, incluindo webhooks e cron, ou snapshot consistente de origem. Não executar a virada como parte da preparação.

Na máquina isolada de migração instalar CLI Supabase atual, Docker e psql 17 ou compatível. Configurar CA da origem em ~/.postgresql/root.crt, URI direta ou pooler de sessão com senha codificada e sslmode=verify-full. A URI será lida sem eco, mas a CLI pode expô-la temporariamente na lista de processos. Usar credencial temporária de exportação, host de acesso restrito e disco cifrado.

```bash
bash kamatera/migrate.sh export /caminho/privado/lote01
# Transportar diretório por SSH validado e conferir hashes em canal independente
# Na VM nova, inspecionar SQL antes de executá-lo com privilégios elevados
bash kamatera/migrate.sh import /caminho/privado/lote01 FRESH_TARGET
```

O import exige banco vazio e hashes válidos. Aplica roles, schema e dados em transação, desliga gatilhos apenas na carga e verifica FKs, RLS e acesso anônimo. Compara contagens, checksum agregado das linhas públicas, políticas, grants e constraints. O diff é posterior ao commit. Divergência bloqueia publicação, manter o volume para diagnóstico e repetir em destino novo. Conferir proprietários, grants de funções, valores das sequências, hashes de senhas e permissões efetivas dos dois usuários de teste. Senhas de roles customizadas, SMTP/OAuth, chaves Vault e segredos externos exigem configuração separada. Não copiar chaves de serviço da plataforma.

**Objetos**. O app atual usa tabelas vetoriais e não chama Storage para arquivos. Verificar storage.buckets e storage.objects mesmo assim. O dump SQL não transporta os bytes. Se houver objetos, seguir o [guia oficial de cópia](https://supabase.com/docs/guides/self-hosting/copy-from-platform-s3), habilitar S3 temporariamente no Storage de destino com S3_PROTOCOL_ACCESS_KEY_ID e S3_PROTOCOL_ACCESS_KEY_SECRET próprios em override privado, bind 127.0.0.1:5000:5000 e endpoint local http://127.0.0.1:5000/s3. Usar túnel SSH, rclone S3 path-style, recriar buckets ausentes e limites, copiar com `rclone copy origem:bucket destino:bucket --immutable` e validar com `rclone check origem:bucket destino:bucket --download`. Conferir owner_id, metadados, privacidade, contagens, políticas e download autenticado. Se houver metadados já importados sem bytes, não sobrescrever. Resolver em cópia nova conforme versões do Storage. Remover o override temporário e revogar suas chaves. Qualquer diferença impede a virada.

## Publicação em homologação

```bash
bash kamatera/deploy.sh
bash kamatera/dc ps
bash kamatera/dc exec -T app node kamatera/probe.mjs
curl -fsS http://127.0.0.1:3101/api/health
# Como administrador na VM, após apontar APENAS o DNS de teste para ela
cd /opt/avanco
sudo bash kamatera/https.sh email-do-operador@example.org
sudo certbot renew --dry-run
```

Nginx termina TLS, não armazena streams em buffer, substitui IPs encaminhados e bloqueia /api/cron/. Configuração presume acesso direto, sem CDN. Conferir DNS A e eventual AAAA. Verificar URLs de redirecionamento, cookies Secure e links de email. Validar /api/health via HTTPS e 404 externo no cron. A saúde da aplicação verifica configuração, Prisma, Redis via HTTP, consulta vetorial e lista de buckets, sem consumir IA/email. Não comprova validade das chaves externas.

Antes de aprovar, testar login, logout, cadastro, recuperação, papéis admin/aluno, isolamento, geração em streaming, PDFs texto e escaneados, OCR, retomada, cotas concorrentes, vetores, materiais, planos, relatórios, celular e falhas de rede. Conferir dependências AMD64, download de modelo, latências, memória e disco. Usar `npm ci && npm run lint && npm test && npm run build` em checkout limpo com Node 24. Para navegador instalar Chromium Playwright, configurar apenas E2E_* sintéticos e executar `npx playwright test --workers=1`. Não executar scripts que carregam .env.local de produção.

## Backup, monitoramento e recuperação

Em VM dedicada como root, criar /etc/avanco com modo 700 e restic.env com modo 600 (sintaxe Bash, valores entre aspas simples). Informar RESTIC_REPOSITORY apontando para armazenamento **já autorizado fora da VM**, RESTIC_PASSWORD_FILE para arquivo 600 com senha aleatória em cofre independente e credenciais de escopo mínimo. Aceita sftp, rest:https ou s3:https. Para S3 usar AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_DEFAULT_REGION e s3:https://ENDPOINT/BUCKET/prefixo do destino já disponível. Antes de usar, confirmar custo, região e política de retenção. Proteger cópias contra exclusão com versionamento/imutabilidade compatível e credencial independente. Sem expurgo automático.

```bash
# Shell root
cd /opt/avanco
git config --global --add safe.directory /opt/avanco
set -a
source /etc/avanco/restic.env
set +a
restic snapshots  # se repositório novo e vazio, inicializar uma vez com restic init
bash kamatera/backup.sh backup
restic snapshots --tag avanco
restic check --read-data
install -m 644 kamatera/avanco@.service kamatera/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now avanco-backup.timer avanco-monitor.timer
# Somente após validar a retenção e autorizar limpeza no destino
systemctl enable --now avanco-cleanup.timer
systemctl list-timers 'avanco*'
journalctl -u avanco@backup -u avanco@monitor -u avanco@cleanup
```

Backup diário às 02 UTC com pg_basebackup físico e WAL, pgconfig, Storage, RDB, revisão e configurações privadas cifradas pelo Restic. Banco e objetos são coletados em momentos diferentes. Se houver gravação no Storage, coordenar janela consistente e verificar objetos. RPO nominal de 24h se o último backup passou. RTO depende do ensaio. Fazer restauração mensal e antes da virada. Monitor a cada 5 min verifica HTTPS, dependências internas, disco <85%, backup <26h e TLS >7 dias. Configurar alerta externo para falha dos serviços systemd e indisponibilidade da VM. Logs Docker locais rotativos, journal e /var/log/nginx/avanco.log. Restringir acesso, revisar dados pessoais e configurar logrotate. O cleanup executa a exclusão de expirados original, por isso só deve ser ativado no momento autorizado e em um único agendador por banco.

**Desastre**. Em máquina limpa isolada, mesma arquitetura, mesma revisão Git, Docker e versões de imagens, sem .env, app.env ou timers. Restaurar acesso Restic pelo cofre. Usar prefixo dr- inédito. Bloquear saída para integrações reais durante o ensaio.

```bash
cd /opt/avanco
# Como root com acesso Git e Restic verificado
bash kamatera/backup.sh restore ID_HEXADECIMAL_DO_SNAPSHOT dr-ensaio01
export COMPOSE_PROJECT_NAME=dr-ensaio01
bash kamatera/dc exec -T db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < kamatera/verify.sql
bash kamatera/dc exec -T db psql -U supabase_admin -d postgres -XAtq < kamatera/inventory.sql
# Revisar segredos, destinatários e DOMAIN antes da aplicação
bash kamatera/dc up -d --wait --build app
bash kamatera/dc exec -T app node kamatera/probe.mjs
```

Conferir hashes, uploads/downloads, limites, logins, contagens e FKs. Manter COMPOSE_PROJECT_NAME no ambiente dos operadores e serviços da recuperação. Ajustar dono dos arquivos protegidos para avanco se voltar a operar com esse usuário. Reemitir TLS, só então avaliar DNS e agendamentos. Nunca restaurar sobre volumes ativos.

## CI/CD e rollback

Workflow .github/workflows/kamatera.yml em push de dev-kamatera, sem execução até KAMATERA_CI_ENABLED=true nas variáveis do repositório. Confirmar disponibilidade e franquia sem custos de ubuntu-24.04. Usa uma base sintética descartável. O deploy exige também KAMATERA_DEPLOY_ENABLED=true, ambiente kamatera-staging com proteção de branch, aprovação e secrets KAMATERA_HOST, KAMATERA_SSH_KEY, KAMATERA_KNOWN_HOSTS verificado fora de banda. Usar runner com acesso SSH permitido pelo firewall, nunca abrir SSH globalmente. Se precisar, selecionar runner privado AMD64 já disponível e isolado para CI. Não usar o próprio host de dados para executar testes de PR.

Para atualização manual executar bash kamatera/deploy.sh SHA_COMPLETO. O script valida a ponta de dev-kamatera, faz fast-forward e cria uma imagem identificada por SHA e hora. Substitui apenas app, com breve interrupção, e tenta reativar a imagem anterior em caso de falha. Para reverter manualmente, usar bash kamatera/rollback.sh. Não apagar as imagens anteriores. O rollback não altera arquivos nem banco. Rever configurações e alinhar a revisão Git antes de novo backup. Atualizações de serviços de dados e schema são separadas.

O adaptador KAMATERA_REDIS_COMPAT trata apenas a diretiva Lua específica do Upstash. APP_CPUS=2, PRISMA_POOL=8 e REDIS_MEMORY=256mb são os padrões ajustáveis em kamatera/.env. Redis usa AOF e noeviction. Monitorar saturação e erros de gravação. A imagem usa CPU e omite CUDA, cache de compilação e binários ONNX alheios ao AMD64.

Virada futura sob autorização separada: reduzir TTL com antecedência, registrar DNS/webhooks atuais, confirmar backup e restore, controlar escritas, executar carga final e comparar inventários, validar canário e só então trocar tráfego. Manter origem preservada. Recuar em falha de autenticação, faturamento, acesso cruzado, inconsistência de dados ou aumento de erros. Antes de novas escritas, restaurar DNS e webhooks originais. Depois delas, isolar escritas com autorização, salvar ambos os lados, reconciliar IDs, eventos idempotentes, pagamentos e dados recentes, conferir inventário e só então reabrir uma origem única.

## Validação local

Build Docker e Next, lint, TypeScript, 182 testes Vitest e 6 Node passaram. Subida dos oito serviços Docker em Linux AMD64, 16 migrações, FKs, RLS, busca vetorial, upload/download, limites de login e cron aprovados em base descartável. Amostra após testes de cerca de 481 MiB nos contêineres, sem build ou inferência simultânea. O tamanho informado por docker image inspect passou de 961 MB na imagem de referência para 381 MB. Validar a instalação em Ubuntu real, TLS, backup externo, restauração, rollback, GitHub Actions e chaves de homologação antes da virada. O diagnóstico anterior das dependências de dev-oracle pede triagem separada. Nenhuma mudança de produto feita.

[Docker no Ubuntu](https://docs.docker.com/engine/install/ubuntu/) e [Supabase self-hosted](https://supabase.com/docs/guides/self-hosting/restore-from-platform).
