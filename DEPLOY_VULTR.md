# Avanço Simulados: homologação Vultr

> Estado deste commit: configuração preparada. Não é evidência de implantação nem autorização de produção.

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
