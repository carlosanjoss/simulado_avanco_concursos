# Avanço Simulados: homologação Vultr

> Homologação acessível desde 15/12/2026 em `https://155.138.223.44/`, sem DNS e sem mudança na produção. Veja o registro operacional abaixo.

## Escopo e isolamento

- Branch exclusiva `dev-vultr`, derivada de `dev` (base `9e07a32`). Reaproveita o Compose da `dev-oracle`; não foi encontrada `dev-kamatera`.
- Destino: Ubuntu 24.04 x86_64, 4 vCPUs, 8 GB RAM, 160 GB SSD. Confira IP e UUID na conta antes de qualquer mudança. Não faça rollout em outro host.
- O build x86_64 usa ONNX Runtime em CPU e não baixa os complementos CUDA opcionais.
- Aplicação e APIs Next.js; extração de PDF/OCR/ONNX no fluxo existente; nenhum worker de fila independente no stack herdado. Supabase privado (PostgreSQL/pgvector, Auth, PostgREST, Storage), Redis local com adaptador HTTP compatível e Nginx. Mudanças preservam interface e regras de negócio.
- Banco e volumes exclusivos e vazios; contas de teste, sem importar dados da produção. Sem mudança de DNS de produção, webhooks reais, nem desligamento de serviços. A branch não dispara o deploy automático da Vercel.
- Preservar Asaas Sandbox (somente fixtures isoladas), OpenRouter e Resend com chaves de homologação. Não habilitar pagamentos reais. Não copiar .env de produção nem colocar chaves no Git.

## Instalação e verificação

1. Pelo console já autorizado, leia a chave pública ED25519 do host para comparação independente. No SSH use identidade autorizada, `StrictHostKeyChecking=yes` e verifique primeiro o acesso com o usuário dedicado. Não desligue o acesso original enquanto não houver sessão nova validada. Use configuração de firewall sem descartar regras existentes. Restrinja SSH às origens autorizadas; só Nginx atende 80/443. Não exponha diretamente portas do banco, Redis, do gateway ou do app.
2. Siga [o guia base](MIGRATION_ORACLE.md), apenas a instalação e a carga inicial sintética A. Substitua `arm64` por `amd64` no repositório Docker e clone `dev-vultr` em `/opt/avanco`. Confirme `uname -m` = `x86_64`. Use chaves do GitHub sem privilégio de escrita para o host. Rode o inicializador só com volumes novos; proteja os arquivos de segredos com modo 0600.
3. Aponte um **subdomínio de homologação autorizado** para o IP da instância, sem mexer em registros da produção. Ajuste `DOMAIN` e a origem dos redirecionamentos para esse domínio. Use ACME e teste renovação; não envie credenciais por HTTP. Siga a seção de publicação do guia.
4. Rode testes locais em Node 24, CI, health e probe no host. Verifique cadastro, confirmação e recuperação, login, papéis, PDF texto e escaneado, geração, histórico, cota concorrente e pagamento Sandbox. Teste reinício e persistência, limite de memória, health do Redis/Storage e recusa de acesso externo aos componentes privados. Colete RAM, disco, CPU e latência em repouso, no build e sob carga sintética moderada.
5. Configure Restic em destino externo **existente e autorizado**, com credenciais limitadas, e valide restauração em volumes novos. Não habilite expurgo. O cron de limpeza original só pode rodar sobre o banco sintético e após confirmar o seu escopo. Não compartilhe acesso nem reinicie processos da produção.
6. Habilite CI em `VULTR_CI_ENABLED=true` após confirmar franquia. Para CD, use o ambiente `vultr-staging`, restrinja à branch e configure `VULTR_DEPLOY_ENABLED` e secrets dedicados `VULTR_HOST`, `VULTR_SSH_KEY`, `VULTR_KNOWN_HOSTS`. Só habilite após implantação inicial validada e com caminho SSH restrito do runner; não abra a porta 22 para qualquer IP por conveniência.

## Recuperação e critérios de saída

- Recuo da aplicação: tag anterior retida, verificação de health e rollback de imagem no script de deploy. Não restaure dados por cima de volumes ativos.
- Recuperação de desastre: restauração isolada de PostgreSQL/WAL, Storage, Redis e segredos em revisão compatível; verifique os inventários, reaplique TLS e valide a aplicação antes de redirecionar tráfego. Meça RTO no ensaio; RPO nominal do backup diário é 24 h, não garantido sem histórico de sucesso.
- O host único não tem alta disponibilidade. Não declare pronta para produção sem HTTPS, métricas sob carga, validação de integrações, teste verificável de restore e aprovação separada para qualquer mudança de tráfego real.

Referências: [Docker Ubuntu](https://docs.docker.com/engine/install/ubuntu/), [Supabase Docker](https://supabase.com/docs/guides/self-hosting/docker), [Vercel por branch](https://vercel.com/docs/project-configuration/git-configuration).

## Evidência desta preparação, 15/12/2026

- Checkout isolado, Node 24 em Linux x86_64. A instalação padrão tentou baixar CUDA e falhou no proxy; com os complementos CUDA opcionais desativados, o módulo ONNX carregou. O modelo da aplicação permanece em CPU. O Dockerfile e o CI receberam a mesma opção.
- ESLint e compilação Next.js/TypeScript concluídos. Vitest: 182 testes aprovados em 39 arquivos. Suites Node de vínculos e relay Asaas: 6 testes aprovados. YAML e sintaxe Bash verificados. O build sem segredos emitiu avisos esperados do SDK de Redis; falta comprovar a ponte Redis no destino.
- Sem conexão SSH da máquina de execução com a instância nesta verificação. Não houve implantação, medição no host, emissão de TLS, checkout real, ativação de CI/CD, configuração de backup externo ou ensaio de recuperação na Vultr.
- O painel mostrou uma instância ativa, US$ 249,86 em crédito restante e US$ 0,14 de cobranças no mês no momento da consulta. [Referência pública de preço](https://agent.vultr.com/): cerca de US$ 40/mês para o plano regular de 4 vCPU/8 GB, sem extras, impostos ou consumo externo. Confirme validade do crédito e franquias na conta antes da publicação.

## Registro operacional: Vultr, 15/12/2026

- Checkout executado: `c302b1f8f416540226ccac2fca897ef4986dd860`, branch `dev-vultr`, imagem `avanco:ip-hml`. Docker 29.1.3 e Compose 2.40.3 instalados via Ubuntu. Serviços de dados em rede Docker privada; app publicado internamente só em `127.0.0.1:3101`. Migrações aplicadas em volumes novos, sem importar produção.
- Nginx ativo com configuração específica do IP. UFW passou a aceitar TCP 80/443 e preservou as regras de SSH anteriores. HTTPS válido da Let's Encrypt, Certbot 5.11 via Snap; emissão com perfil `shortlived`, webroot `/var/www/html`. Timer ativo, teste de renovação com hook de reload do Nginx aprovado. O certificado inicial expira em 22/12/2026.
- HTTP 200 pela internet para a página inicial, o exemplo e `/api/health`. Verificação externa negativa: `/api/cron/cleanup` devolveu 404. PostgreSQL, Supabase e autenticação responderam nas verificações; o probe do contêiner cobre Redis, leitura vetorial e lista de buckets.
- As únicas variáveis copiadas do arquivo local autorizado foram as duas chaves de homologação e o remetente. A transferência foi por SSH com verificação de host e arquivo protegido; não houve cópia de segredos da Vercel, do banco ou de pagamentos. OpenRouter aceitou a autenticação sem geração. O cadastro sintético retornou HTTP 200, com confirmação pedida e envio de verificação aceito pelo Resend no endereço oficial de simulação. Não se testou entrega para uma caixa real nem geração completa. Asaas desligado.
- Medição pontual após o primeiro start, sem carga: cerca de 1,1 GiB de RAM em uso; não é teste de capacidade. Ainda faltam carga/concorrência no host, backup externo e restauração isolada, alerta externo, ensaio de rollback, automação de CI/CD e revisão do acesso administrativo. Não usar esta homologação como autorização para virar a produção.

## Security controls from the staging audit

- Apply the Nginx template to the existing site only after reviewing a diff, preserving its certificate and ACME webroot. Validate with nginx -t, reload and verify both ordinary and error responses. CSP is report-only: check the browser console with sign-in, dashboard, PDF worker, theme and the quiz before introducing nonces and enforcement. HSTS is sent only for DNS hostnames and starts at 300 seconds; do not use includeSubDomains or preload without a separate domain-wide review.
- Monitoring and cleanup are separate from backup. The monitor checks public health, the container probe, remaining disk and the actual origin certificate. The TLS warning defaults to 24 hours and can be tuned using AVANCO_TLS_WARN_SECONDS through an operator-controlled service drop-in. Check exit status in the journal, and wire an independently hosted alert before relying on monitoring. This commit does not activate timers or schedule backups.
- Before starting the cleanup timer, run the app probe against a disposable database containing expired drafts, current drafts, and active user materials. Verify only expired drafts are removed, confirm the run in the journal and enable the timer only on the approved host. Do not test cleanup against user data.
- The Vultr workflow pins Checkout and Setup Node to verified release commits and gates on a production npm advisory scan. Container base tag/digest inventory and an authenticated OS/image scanner are still separate work; do not freeze a guessed digest. Audit failures are blocking, not suppressed.

## Validação de correções e operação SSH

- Ative apenas a revisão validada de homologação. A migração aditiva 018 deve ser aplicada antes de iniciar o app que usa as reservas; use a mesma transação e modo ON_ERROR_STOP com que as migrações foram validadas. Não reaplique o conjunto todo sobre dados existentes. Reter a imagem anterior permite rollback do app; ela ignora a nova tabela.
- No IP da Vultr, use o atualizador específico para recarregar o template do Nginx. Ele valida a configuração, o HTTPS e restaura a anterior se falhar. A política CSP fica em Report-Only; não é bloqueio ativo. O domínio definitivo deve ser verificado e configurado separadamente.
- Para restringir SSH, valide primeiro o login pela chave cadastrada na conta operacional e a elevação administrativa prevista, mantendo o console Vultr ativo. Só então desative raiz remota e autenticação por senha, valide a sintaxe, recarregue o daemon e reabra uma sessão por chave antes de ajustar o firewall para origens estáveis autorizadas. Não use o servidor para guardar a chave privada.
- Nesta rodada, não habilitar backup automático nem ativar a limpeza de dados sem validar a retenção e o escopo em base descartável. O monitor local verifica app, disco e certificado; não substitui alerta externo.
