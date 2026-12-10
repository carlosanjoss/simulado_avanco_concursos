# Avanço Simulados · sistema visual

A interface é um caderno de estudo: o material, a questão e a próxima ação têm prioridade. A linguagem usa papel, tinta, regras finas e acentos pontuais. Gradientes, texturas, inclinação e elevação não são necessários para ordenar conteúdo. O logotipo original é aplicado por `BrandLogo`, sem recriar ou recolorir o arquivo.

## Fundamentos

Os tokens de marca vivem em [brand.css](../src/app/brand.css); o ambiente autenticado em [workspace.css](../src/app/workspace.css). CSS de uma família, como acesso, administra apenas o layout específico. Ao editar uma tela, prefira os tokens ao uso de hexadecimal ou de utilitários antigos.

| Uso | Token | Claro | Escuro |
|---|---|---|---|
| Fundo | `--av-paper` | #F5F4EF | #141C29 |
| Superfície | `--av-surface` | #FFFEFA | #1D2736 |
| Texto | `--av-ink` | #15243A | #EEF1F7 |
| Texto secundário | `--av-muted` | #4B5768 | #B7C3D3 |
| Link | `--av-blue` | #20498D | #B1CCFF |
| Ação preenchida | `--av-action` | #244980 | #3860A2 |
| Divisória decorativa | `--av-line` | #DEDFDC | #384657 |
| Limite de controle | `--av-control` | #818997 | #8492A6 |
| Destaque editorial | `--av-emphasis` | #F0BC56 | #F0BC56 |

- Texto em Manrope nos títulos e Source Sans no corpo. As fontes são locais (`woff2`), com fallback de sistema. Use a hierarquia de títulos em vez de cor ou ícones para organizar uma página.
- Espaçamento em 4, 8, 12, 16, 24, 32 e 48 px com raiz de 16 px; cantos compartilhados de 6 px para controles e 8 px para painéis. Reserve a sombra para uma sobreposição quando a separação realmente precisar dela.
- `--av-ok(-bg)`, `--av-warn(-bg)` e `--av-danger(-bg)` formam pares para sucesso, alerta e erro. Combine cor com texto ou estado semântico. A linha decorativa não substitui a borda funcional nem o foco.
- Texto principal/fundo: 14,17:1 claro e 15,12:1 escuro; branco/ação primária: 8,98:1 e 6,24:1; contorno/superfície: 3,49:1 e 4,76:1. Esses cálculos são de pares sólidos, não certificação da aplicação. Referência: [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

## Peças e estados

| Peça | Regra de uso |
|---|---|
| `.brand-cta`, `.brand-secondary`, `.brand-link` | Uma ação preenchida por contexto. Contorno para alternativa e link sublinhado para navegação. |
| `.brand-icon-control`, `.brand-ui-control` | Controle com contorno, tamanho confortável, foco visível e nome acessível quando só há ícone. |
| `.brand-card`, `.brand-panel`, `.brand-inset` | Painéis planos. Agrupe conteúdo relacionado; não use cartão dentro de cartão só para criar margem. |
| `.brand-status-*`, `BrandState` | Textos de sucesso/erro/alerta; estado vazio ou carregando acompanha o próximo passo. Use progresso indeterminado só quando o total não é conhecido. |
| `BrandDialog` e diálogo nativo do checkout | Nome acessível, Modal nativo, Escape e retorno de foco. A ação que inicia pagamento nunca recebe foco inicial. |
| `PasswordField` | Rótulo associado, ajuda e erro vinculados e controle Mostrar/Ocultar. |
| `.brand-table` | Título, cabeçalhos e região de rolagem identificável quando a tabela realmente exigir largura. |
| Grupo de visão do relatório | Botões nativos com `aria-pressed` e descrição do grupo, sem simular abas sem teclado. |

Exponha indisponibilidade com `disabled` real e texto explicativo quando necessário. Não invente progresso, preço, confirmação ou capacidade de um plano. Para seleção e filtros use controles nativos e rótulos visíveis ou nomes acessíveis equivalentes. Respeite `prefers-reduced-motion`.

## Composição

- **Públicas:** capa mostra um recorte, não dois simulados concorrentes. Exemplo é independente e o link de cadastro entra após a devolutiva. Preços e documentos têm leitura direta; o índice jurídico abre sob demanda no celular.
- **Conta:** preserva a mesma assinatura visual, mas o formulário vem primeiro e os elementos editoriais são secundários em telas estreitas.
- **Estudo:** dê destaque para retomar/criar, use listas para histórico e biblioteca e retire as métricas do caminho principal. O simulado dá protagonismo ao enunciado, alternativas e confirmação.
- **Administração:** prioridades são escaneabilidade, dados inteiros, rolagem só dentro das tabelas largas, filtros com nomes e estados de erro explícitos.

A barra lateral aparece a partir de 1100 px; abaixo disso use o diálogo de menu. A área de acesso se divide a partir de 850 px. O índice legal fica lateral a partir de 900 px. Gerador e perfil respondem ao contêiner (670 px) e não apenas à tela. Valide 320, 375, 390, 414, 768, 1024, 1280, 1440, 1920 e 2560 px; verifique leitura, teclado, bordas de foco e estados de erro em claro/escuro. Teste telas com textos prolongados e dados vazios.
