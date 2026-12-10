# Checkout mensal Asaas Sandbox

Integração piloto exclusivamente de homologação. A assinatura só existe para uma conta sintética escolhida, em banco isolado. Não utilize credenciais ou cartão reais. O Asaas Sandbox é o único checkout desta versão e só pode ser usado pela conta piloto. Não há vendas públicas. Preserve as assinaturas anteriores.

## Configuração (não colocar valores secretos no repositório)

Em local com PostgreSQL local, ou em Preview isolado:

- `ASAAS_SANDBOX_ENABLED=1`
- `ASAAS_API_KEY`: chave da conta **Sandbox**
- `ASAAS_SANDBOX_WEBHOOK_TOKEN`: token próprio para autenticação do webhook, diferente da chave de API, mínimo 24 caracteres
- `ASAAS_SANDBOX_PRICE_CENTS=2490`: valor fictício permitido; ajuste de preço comercial não faz parte deste teste
- `ASAAS_SANDBOX_USER_ID`: ID de um usuário sintético sem assinatura Nuvemshop no banco de homologação
- `ASAAS_SANDBOX_APP_ORIGIN`: origem HTTPS acessível do Preview, sem caminho
- `ASAAS_SANDBOX_DATABASE_PROJECT_REF`: referência do projeto Supabase de homologação, necessária para Preview. `DATABASE_URL` precisa pertencer a essa referência (host direto ou usuário `postgres.<ref>` no pooler Supabase). Não é usada uma segunda conexão.

Antes de habilitar a flag, confira que `public."PaymentEvent"` e `public."Subscription"` têm RLS ativo e não concedem acesso direto a `PUBLIC`, `anon` ou `authenticated`. A integração rejeita pedidos se essa checagem somente leitura falhar.

O código bloqueia a configuração em Production, bloqueia o projeto conhecido de produção, não aceita um host de API configurável e nunca segue redirecionamentos do provedor.

No Asaas Sandbox, configure POST para `/api/webhooks/asaas`, com o token acima (chega no cabeçalho `asaas-access-token`). Eventos: `CHECKOUT_PAID`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CHARGEBACK_DISPUTE`, `PAYMENT_AWAITING_CHARGEBACK_REVERSAL`, `SUBSCRIPTION_UPDATED`, `SUBSCRIPTION_INACTIVATED`, `SUBSCRIPTION_DELETED`. O webhook precisa ser alcançável pelo provedor; se o Preview estiver protegido, planeje acesso apenas a essa rota com proteção equivalente, não desative a proteção de todo o site nem exponha segredos em links.

## Verificação da integração

1. Acesse `/dashboard/assinatura` como a conta sintética permitida. O botão **Testar checkout Asaas** abre a confirmação de checkout, depois uma página no domínio Sandbox.
2. O retorno de sucesso mostra **pendente**. Só cobrança de cartão canônica e confirmada na API Sandbox pode conceder acesso. `CHECKOUT_PAID` registra apenas a etapa do checkout no banco, sem consultar listagem ou ativar o Pro. `PAYMENT_CONFIRMED` e `PAYMENT_RECEIVED` consultam a cobrança canônica por ID na API Sandbox, conferem a sessão e podem ativar o acesso. Renovações só atualizam a conta já ligada à assinatura Asaas.
3. Em homologação, verifique a primeira cobrança, uma renovação, mensagens repetidas, cancelamento e depois estorno. A renovação não soma meses por entrega: cada pagamento tem seu ciclo (mesmo ID não concede mais prazo; dois eventos de confirmação do mesmo pagamento não duplicam).
4. Cancelamento da assinatura mantém o período efetivamente pago. Estorno total pode deixar apenas um período anterior válido; estorno parcial não revoga automaticamente. Disputa/reversão tira a cobertura do pagamento disputado; eventual vitória não restaura automaticamente nesta versão de teste. Intervenção futura deve reconciliar pela fonte canônica.
5. A sessão dura 20 minutos. Resposta de criação incerta, como timeout, não abre outro checkout: tente depois que a janela da sessão expirar. Reentregas da confirmação do checkout e da cobrança são idempotentes.

`PaymentEvent` guarda, separadamente, as chaves da intenção, da cobrança e da entrega, e `Subscription` guarda a projeção do acesso da conta. Não há migração, relaxamento de RLS, retenção de dados de cartão ou registro de payloads/segredos em logs. O painel financeiro legado fica limitado ao provedor Nuvemshop; ações administrativas manuais da Nuvemshop não alteram registros Asaas.

## Referências

- [Checkout com assinatura](https://docs.asaas.com/docs/checkout-com-assinatura-recorrente)
- [Eventos de checkout](https://docs.asaas.com/docs/eventos-para-checkout)
- [Recuperar a cobrança canônica por ID](https://docs.asaas.com/reference/recuperar-uma-unica-cobranca)
- [Cobranças](https://docs.asaas.com/docs/webhook-para-cobrancas) e [assinaturas](https://docs.asaas.com/docs/eventos-para-assinaturas)
- [Autenticação do webhook](https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook)

## Registro visual do piloto

Para repetir o fluxo com uma conta sem plano, crie uma conta sintética na homologação e confirme a ausência de assinatura antes de trocar o piloto. Atualize apenas a variável de Preview da branch dev e faça um novo deploy de Preview; não apague nem altere a assinatura do piloto anterior para repetir o teste.

O roteiro de capturas é: formulário de login sem credenciais preenchidas; painel da conta sintética no plano gratuito; confirmação do Pro mensal; checkout no domínio Sandbox; confirmação fictícia do Asaas; painel com o Pro ativo. Não capture campos preenchidos de cartão, e-mail ou senha. No banco de homologação, confirme uma assinatura e uma cobrança para a conta deste teste.
