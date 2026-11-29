# GameBug — Etapa 3 (Carrinho e compra): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar a compra completa:
- carrinho por sessão com cupons;
- checkout com cartão fictício ou Pix simulado;
- pedidos e biblioteca dos comprados;
- e-mails de pedido;
- os 12 bugs do `checkout_bug_user`, também no sorteio do `chaos_user`.

**Arquitetura:**
- Um módulo `commerce` na API, com quatro partes:
  - `pricing.ts`: funções puras de preço, cupom e parcelas, sem banco;
  - `cart.service.ts`;
  - `checkout.service.ts`;
  - `orders.service.ts`.
- O carrinho guarda só os ids dos jogos e o código do cupom. Totais são recalculados a cada leitura, com o preço vigente do `CatalogService` no relógio da sessão. O pedido grava uma cópia dos valores.
- O estado inicial da biblioteca é criado **sob demanda**: na 1ª chamada de qualquer rota de compra da sessão, marcado por `TestSession.commerceInitAt`. O reset apaga tudo e zera essa marca. Isso evita que o login dependa do módulo de compra.
- Os validadores (CPF, Luhn, validade) ficam em `packages/shared`, usados pela API e pelo formulário.
- No web, um módulo `commerce/` com a API e as páginas Carrinho, Checkout, Pedidos, Pedido e Biblioteca, e o ícone do carrinho no cabeçalho.

**Stack:** a mesma. Não entra dependência nova.

**Spec:** `docs/superpowers/specs/2026-11-29-etapa-3-carrinho-e-compra-design.md`, que é a autoridade. Leia-o inteiro. Os padrões de bug, flags, sessão e caixa de areia estão nas specs e nos planos das Etapas 1 e 2, e no código de `apps/api/src/catalog/reviews.service.ts`.

## Restrições globais

- Valem todas as restrições dos planos das Etapas 0 a 2 e do `CLAUDE.md`:
  - bugs só via `isActive(alvo, código, env)`, com comentário `// ⚠️ Bug proposital (CÓDIGO): ...` no ponto do desvio;
  - bugs de frontend só por `presentationId`, via `useVariant`;
  - Problem Details, com validação → 422;
  - Swagger e `openapi.json` em dia;
  - `check:bundle` limpo;
  - sem atribuição do Claude nos commits;
  - migrações geradas offline com `prisma migrate diff` (veja o plano da Etapa 1);
  - datas de regra sempre por `now(session)`;
  - intermitência só por contador gravado na sessão, nunca `Math.random`.
- Dinheiro: centavos inteiros no banco e no `pricing.ts`. A API devolve reais `number` com 2 casas.
- Valores do spec, copiados:
  - carrinho com no máximo **10** itens;
  - cupons `BEMVINDO10` (10%), `MENOS20` (R$ 20,00, base ≥ R$ 100,00), `VERAO2025` (expirado) e `UMAVEZ` (15%, um pedido pago por sessão);
  - parcelas de **1x a 6x**, parcela mínima **R$ 10,00**, centavos que sobram na **1ª** parcela;
  - Pix vence em **30 minutos** no relógio da sessão;
  - cartões mágicos: `4111111111111111` aprovado, `4000000000000002` recusado pelo emissor, `4000000000009995` saldo insuficiente;
  - nome do comprador com 3 a 100 caracteres e pelo menos 2 palavras; nome no cartão com 3 a 50; CVV com 3 dígitos;
  - atraso do `CHK_CUPOM_LENTO`: **8000 ms**; janela do `CHK_PAGAMENTO_DUPLICADO`: **3000 ms** (hora real).
- Mensagens fixas (Problem Details `detail`):

| Situação | Status | Mensagem |
| --- | --- | --- |
| Jogo já no carrinho | 409 | "Este jogo já está no carrinho." |
| Jogo já na biblioteca | 409 | "Você já tem este jogo." |
| Carrinho cheio | 409 | "O carrinho aceita no máximo 10 jogos." |
| Jogo num Pix aguardando | 409 | "Este jogo está num pedido aguardando pagamento." |
| Item fora do carrinho | 404 | "Este jogo não está no carrinho." |
| Cupom inexistente | 422 | "Cupom inválido." |
| Cupom expirado | 422 | "Este cupom expirou." |
| Só itens em promoção | 422 | "Este cupom não vale para jogos em promoção." |
| `MENOS20` abaixo do mínimo | 422 | "Este cupom vale para compras a partir de R$ 100,00." |
| `UMAVEZ` já usado | 409 | "Você já usou este cupom." |
| Carrinho vazio no checkout | 409 | "Seu carrinho está vazio." |
| Total mudou | 409 | "Os preços mudaram. Confira o novo total." |
| Cartão recusado | 402 | "Pagamento recusado pelo emissor." |
| Saldo insuficiente | 402 | "Saldo insuficiente." |
| Pix expirado | 409 | "Este Pix expirou." |
| Confirmar Pix de pedido por cartão | 409 | "Este pedido não é Pix." |
| Validade vencida | 422 (campo `pagamento.validade`) | "Cartão vencido." |
| Pedido inexistente ou de outra sessão | 404 | "Pedido não encontrado." |

- Os 12 códigos de bug: `CHK_CUPOM_ACUMULA_PROMO`, `CHK_TOTAL_CENTAVO`, `CHK_ACEITA_JOGO_COMPRADO`, `CHK_UMAVEZ_REUTILIZAVEL`, `CHK_VALIDADE_PASSADA`, `CHK_CUPOM_CAIXA_ESPACO`, `CHK_CONTADOR_DESATUALIZADO`, `CHK_CUPOM_LENTO`, `CHK_PAGAMENTO_DUPLICADO`, `CHK_ERROS_SEM_ANUNCIO`, `CHK_STATUS_201_VIRA_200` e `CHK_PEDIDO_SEM_DESCONTO`.

## Foco de revisão

1. **Corrida no checkout do `qa_user`:** dois `POST /api/checkout` simultâneos, com a **mesma** chave, devem dar 1 pedido. Com chaves **diferentes**, também 1 pedido, e o segundo recebe 409 "Seu carrinho está vazio.". Exige que o checkout trave a sessão (`SELECT ... FOR UPDATE` em `test_sessions` dentro de uma transação). → teste na Task 6.
2. **Promoção que vence entre o carrinho e o pagamento:** o relógio avança para depois de uma promoção, e o `total_esperado` antigo dá 409 com os totais novos. O cupom que dependia disso é reavaliado (`aviso_cupom`). → testes nas Tasks 5 e 6.
3. **Entradas estranhas no checkout:**
   - CPF `111.111.111-11`, CPF com máscara ou sem ela (os dois valem, se válidos);
   - cartão com espaços ou sem eles;
   - validade `13/30`, `00/30`, `1/30`;
   - validade no mês corrente do relógio (vale) e no mês anterior (não vale);
   - parcelas 7, ou 6 num total de R$ 50,00 (parcela abaixo do mínimo) → 422.

   → teste na Task 6.
4. **Reset no meio de tudo:** depois de compras, Pix pendente e `UMAVEZ` usado, o `POST /api/test/reset` volta aos 2 jogos iniciais, 2 pedidos, carrinho vazio, cupom liberado e contador zerado. A numeração volta a `GB-0003`. → teste na Task 4.
5. **Sessões paralelas:** duas sessões do `qa_user` não veem carrinho, pedidos nem biblioteca uma da outra. O `GET /api/orders/{id}` da outra sessão dá 404. → teste na Task 7.

---

## Estrutura de arquivos

```
docs/produto/05-carrinho-e-compra.md (novo), 03-caixa-de-email.md, 90-guia-de-teste.md
packages/shared/src/commerce.ts                       schemas Zod, validadores (CPF, Luhn, validade), parcelas
apps/api/
  prisma/schema.prisma (+ migração commerce)
  src/bugs/definitions/checkout.ts, index.ts, packs.ts, active.ts, README.md
  src/commerce/pricing.ts                             cálculo puro: base, cupom, totais, parcelas
  src/commerce/coupons.ts                             tabela dos 4 cupons
  src/commerce/initial-state.ts                       biblioteca e pedidos iniciais, ensureInitialized
  src/commerce/cart.service.ts, cart.controller.ts
  src/commerce/checkout.service.ts, checkout.controller.ts
  src/commerce/orders.service.ts, orders.controller.ts, library.controller.ts
  src/commerce/emails.ts                              os 2 e-mails de pedido
  src/commerce/commerce.module.ts
  src/catalog/catalog.service.ts                      vigentes(session), na_biblioteca no detalhe
apps/web/src/
  commerce/api.ts                                     chamadas e chaves do TanStack Query
  commerce/masks.ts                                   máscaras de CPF, cartão e validade
  commerce/CartBadge.tsx
  pages/CartPage.tsx, CheckoutPage.tsx, OrdersPage.tsx, OrderPage.tsx, LibraryPage.tsx
  presentation/ids.ts                                 5 ids novos
```

---

### Task 1: Documentação da compra (antes do código)

**Arquivos:** Criar `docs/produto/05-carrinho-e-compra.md`; modificar `docs/produto/03-caixa-de-email.md`, `docs/produto/90-guia-de-teste.md` e `apps/web/src/pages/DocsPage.test.tsx`.

**Interfaces:**
- Produz: as regras, as mensagens e os critérios que as tarefas seguintes copiam.

- [ ] **Passo 1: Testes que falham** em `DocsPage.test.tsx`:
  - `"o índice lista Carrinho e compra"`;
  - `"o guia cobre o checkout_bug_user, os cartões mágicos e o e-mail único"`: o guia contém `checkout_bug_user`, `4000 0000 0000 0002`, "e-mail único" e "biblioteca inicial".
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- DocsPage`. Esperado: FAIL.
- [ ] **Passo 3: Escrever.**
  - `05-carrinho-e-compra.md` cobre as seções 5.1 a 5.9 do spec: regras, a tabela de mensagens acima, cupons, cartões mágicos, parcelas, Pix, status, o campo `na_biblioteca` e os critérios "Dado / Quando / Então". Não cita bug nenhum.
  - `03-caixa-de-email.md` ganha os 2 e-mails da seção 5.8.
  - O guia é atualizado conforme a seção 8 do spec, com os 2 jogos iniciais pelo nome (os slugs vêm da Task 4: escolha agora 2 jogos sem promoção em `catalog/data/games.ts` e use os mesmos lá).
- [ ] **Passo 4: Rodar.** O mesmo comando, e `format:check`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `docs: regras do carrinho e da compra e guia de teste atualizado`

### Task 2: Schemas e validadores compartilhados

**Arquivos:**
- Criar: `packages/shared/src/commerce.ts`
- Modificar: `packages/shared/src/index.ts`, `packages/shared/src/catalog.ts` (`na_biblioteca` no detalhe)
- Teste: `apps/api/test/commerce/validators.spec.ts`

**Interfaces:**
- Produz:
  - `isValidCpf(cpf: string): boolean`: aceita com ou sem máscara; 11 dígitos; dígitos verificadores; todos iguais → false.
  - `isValidCardNumber(n: string): boolean`: ignora espaços; exatamente 16 dígitos; Luhn.
  - `parseExpiry(v: string): { mes: number; ano: number } | null`: só `MM/AA` com 2 dígitos cada e mês 01–12; `ano` = 2000 + AA.
  - `isExpiryValid(v: { mes; ano }, agora: Date): boolean`: vale até o último dia do mês, em UTC.
  - `installmentOptions(totalCentavos: number): { n: number; parcelaCentavos: number; primeiraCentavos: number }[]`: de 1 a 6, só com `floor(total / n) >= 1000`; `primeira = total - parcela * (n - 1)`. A 1x sempre existe.
  - Schemas Zod (os mesmos nomes de campo da API, em snake_case):
    - `cartSchema`: `{ itens: { jogo_id, slug, nome, preco, preco_promocional, em_promocao, preco_vigente }[], quantidade, subtotal, cupom: { codigo, desconto } | null, desconto_cupom, total, aviso_cupom: string | null, agora: string }` (`agora` = `now(session)` em ISO; a tela usa para checar a validade do cartão);
    - `addCartItemSchema` `{ jogo_id: int }`, `applyCouponSchema` `{ codigo: string 1..30 }`;
    - `checkoutRequestSchema`: `{ comprador: { nome, cpf, email }, pagamento: { tipo: "cartao", numero, nome, validade, cvv, parcelas } | { tipo: "pix" }, total_esperado: number }`, discriminado por `tipo`. O nome do comprador usa trim e exige 2 palavras. A validade passa por `parseExpiry` (o "não vencida" fica no servidor, que tem o relógio);
    - `orderSchema`: `{ id, numero, criado_em, status: "pago" | "aguardando_pagamento" | "recusado" | "expirado", itens: { jogo_id, slug, nome, preco_pago, preco_original }[], subtotal, cupom: string | null, desconto_cupom, total, pagamento: { tipo: "cartao", final, parcelas } | { tipo: "pix", codigo, expira_em }, comprador_email }`;
    - `orderSummarySchema`: `{ id, numero, criado_em, status, quantidade, total }`;
    - `libraryItemSchema`: `{ jogo_id, slug, nome, comprado_em }`.
  - `gameDetailSchema` ganha `na_biblioteca: boolean` (sempre `false` sem login).

- [ ] **Passo 1: Testes que falham** em `validators.spec.ts`:
  - CPF: `"529.982.247-25"` e `"52998224725"` → true; `"111.111.111-11"`, `"529.982.247-24"`, `"5299822472"` → false;
  - cartão: `"4111 1111 1111 1111"`, os 3 mágicos → true; `"4111111111111112"`, 15 dígitos → false;
  - `parseExpiry`: `"12/30"` → `{12, 2030}`; `"13/30"`, `"00/30"`, `"1/30"`, `"12/2030"` → null;
  - `isExpiryValid({mes:11, ano:2026}, 2026-11-30T23:59Z)` → true; `{10, 2026}` no mesmo instante → false;
  - `installmentOptions(5000)` → 1x a 5x; `installmentOptions(10001)` → 6x com parcela `1666` e primeira `1671`; `installmentOptions(900)` → só 1x;
  - `checkoutRequestSchema`: nome `"Ana"` → erro em `comprador.nome`; parcelas 7 → erro em `pagamento.parcelas`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- validators`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** em `packages/shared/src/commerce.ts` e reexportar no `index.ts`.
- [ ] **Passo 4: Rodar.** O mesmo, mais `corepack pnpm typecheck`. Esperado: PASS (o `na_biblioteca` novo quebra o typecheck da API até a Task 5; preencha `na_biblioteca: false` no `CatalogService.detail` agora).
- [ ] **Passo 5: Commit.** `feat(shared): schemas da compra e validadores de CPF, cartão e validade`

### Task 3: Bugs da compra, pacote e seeds

**Arquivos:**
- Criar: `apps/api/src/bugs/definitions/checkout.ts`
- Modificar: `bugs/definitions/index.ts`, `bugs/packs.ts`, `bugs/active.ts` (`BugCode`), `bugs/README.md`, `bugs/definitions/catalog.ts` (`CHAOS_SEEDS` recalculadas, se o teste acusar)
- Teste: `apps/api/test/bugs/checkout-definitions.spec.ts`, `catalog-definitions.spec.ts`

**Interfaces:**
- Produz:
  - `CHECKOUT_BUGS: readonly BugDefinition[]` com os 12 códigos, área `"checkout"`, escopo `"sessao"`, tipos e descrições da seção 7 do spec, e sintomas únicos começando por "Carrinho:", "Checkout:" ou "Pedidos:".
  - `frontend: true` com `presentationId` novo (16 hexadecimais aleatórios) só nos 5: `CHK_VALIDADE_PASSADA`, `CHK_CONTADOR_DESATUALIZADO`, `CHK_CUPOM_LENTO`, `CHK_PAGAMENTO_DUPLICADO` e `CHK_ERROS_SEM_ANUNCIO`.
  - `PACKS.checkout` = os 12.
  - `BugCode` com os 12.
- [ ] **Passo 1: Testes que falham:**
  - `"12 bugs da compra, todos sessao, com sintoma único"`;
  - `"os 5 de frontend têm presentationId distinto de todos os outros"`;
  - `"pacote checkout = os 12"`;
  - `"o catálogo sorteável tem 26"`;
  - as seeds do README ainda sorteiam o bug que dizem (o teste existente da Etapa 2 vai acusar; recalcule e atualize `CHAOS_SEEDS` e o README).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- definitions`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** O README ganha a tabela dos 12, com como reproduzir cada um pelo `checkout_bug_user`.
- [ ] **Passo 4: Rodar** todo o `test/bugs`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): catálogo de bugs da compra e pacote do checkout_bug_user`

### Task 4: Esquema, estado inicial, biblioteca e reset

**Arquivos:**
- Criar: `apps/api/src/commerce/initial-state.ts`, `library.controller.ts`, `commerce.module.ts`, `prisma/migrations/<ts>_commerce/migration.sql`
- Modificar: `schema.prisma`, `app.module.ts`
- Teste: `apps/api/test/commerce/initial-state.e2e.spec.ts`

**Interfaces:**
- Produz:
  - Modelos Prisma (todos com `sessionId` em cascade):
    - `CartItem` (`sessionId`, `gameId`, `addedAt`), único em `(sessionId, gameId)`;
    - `TestSession` ganha `cartCoupon String?`, `commerceInitAt DateTime?`, `orderSeq Int @default(0)`, `cardOrdersPaid Int @default(0)` e `cartHoldUntil DateTime?` (hora real; usado só pelo `CHK_PAGAMENTO_DUPLICADO`);
    - `Order` (`id` uuid, `sessionId`, `numero` texto, `status` enum, `createdAt` no relógio, `subtotalCentavos`, `cupom String?`, `descontoCentavos`, `totalCentavos`, `pagamentoTipo`, `cartaoFinal String?`, `parcelas Int?`, `pixCodigo String?`, `pixExpiraEm DateTime?`, `compradorNome`, `compradorEmail`, `idempotencyKey String?`), único em `(sessionId, idempotencyKey)`;
    - `OrderItem` (`orderId`, `gameId`, `precoPagoCentavos`, `precoOriginalCentavos`);
    - `LibraryEntry` (`sessionId`, `gameId`, `compradoEm`, `orderId`), **único** em `(sessionId, gameId)`;
    - `CouponUse` (`sessionId`, `codigo`, `orderId`), único em `(sessionId, codigo)`. O serviço confere o uso antes de aceitar o cupom; o bug `CHK_UMAVEZ_REUTILIZAVEL` pula essa conferência, e a gravação usa `createMany({ skipDuplicates: true })` para o 2º uso não quebrar no índice.
  - `INITIAL_LIBRARY_SLUGS: readonly [string, string]`: os 2 jogos escolhidos na Task 1.
  - `CommerceState.ensureInitialized(session: TestSession): Promise<void>`: se `commerceInitAt` é null, trava a sessão (`FOR UPDATE`), cria os 2 pedidos `pago` (`GB-0001` e `GB-0002`, um jogo cada, cartão final `1111`, 1x, sem cupom, datados 30 e 10 dias antes de `startedAt`), as 2 entradas da biblioteca, `orderSeq = 2`, e grava `commerceInitAt`. Só para usuários de teste pré-cadastrados (`accountId` null). Contas do cadastro só gravam `commerceInitAt`.
  - Reset `"compras"` registrado no `SandboxRegistry`: apaga itens, pedidos, biblioteca e usos de cupom da sessão; zera `cartCoupon`, `commerceInitAt`, `orderSeq`, `cardOrdersPaid` e `cartHoldUntil`.
  - `GET /api/library` (tag "Biblioteca", exige login) → `LibraryItem[]`, da compra mais nova para a mais antiga.
- [ ] **Passo 1: Testes que falham:**
  - `"qa_user começa com os 2 jogos e 2 pedidos pagos"` (a 1ª chamada ao `GET /api/library` inicializa);
  - `"conta do cadastro começa vazia"`;
  - `"duas chamadas simultâneas à 1ª leitura não duplicam o estado inicial"`;
  - `"reset volta ao estado inicial"` (Foco 4: com itens no carrinho, pedidos extras via inserção direta no banco, `CouponUse` e contadores; depois do reset, 2 jogos, 2 pedidos, carrinho vazio, sem usos, `orderSeq = 2` na reinicialização);
  - `"sem login → 401"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- initial-state`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Gerar a migração com `prisma migrate diff`.
- [ ] **Passo 4: Rodar** o mesmo e `test/schema.spec.ts`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): pedidos, biblioteca, estado inicial e reset da compra`

### Task 5: Cálculo e API do carrinho

**Arquivos:**
- Criar: `apps/api/src/commerce/pricing.ts`, `coupons.ts`, `cart.service.ts`, `cart.controller.ts`
- Modificar: `catalog/catalog.service.ts`, `commerce.module.ts`
- Teste: `apps/api/test/commerce/pricing.spec.ts`, `cart.e2e.spec.ts`, `cart-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Tasks 2, 3 e 4.
- Produz:
  - `CatalogService.vigentes(session: TestSession): Promise<Map<number, { slug; nome; precoCentavos; vigenteCentavos; emPromocao }>>`, reaproveitando o `ver` privado.
  - `CatalogService.detail` preenche `na_biblioteca` com login, pela tabela `LibraryEntry`. Com `CHK_ACEITA_JOGO_COMPRADO`, vem sempre `false`.
  - `COUPONS: Readonly<Record<string, { tipo: "percentual"; pct: number } | { tipo: "fixo"; centavos: number; minimoCentavos: number } | { tipo: "expirado" }>>`, com `umaVez: true` só no `UMAVEZ`.
  - `priceCart(itens: { vigenteCentavos; emPromocao }[], cupom: CouponRule | null, opts: { acumulaPromo: boolean; truncaPorItem: boolean }): { subtotal; base; desconto; total; recusa: string | null }`, tudo em centavos:
    - correto: base = soma dos itens sem promoção; percentual = `Math.round(base * pct / 100)` sobre a base; fixo só se `base >= minimo`; desconto ≤ base;
    - `acumulaPromo` (bug): base = subtotal;
    - `truncaPorItem` (bug): percentual = soma de `Math.floor(item * pct / 100)` dos itens da base.
  - `CartService`: `get(session)`, `add(session, jogoId)`, `remove(session, jogoId)`, `applyCoupon(session, codigo)`, `removeCoupon(session)`, todos devolvendo `Cart` e chamando `ensureInitialized` antes.
    - `get` reavalia o cupom; se a regra deixou de valer, limpa `cartCoupon` e devolve `aviso_cupom` com a mensagem da recusa (só nessa leitura).
    - `add` confere, nesta ordem: jogo existe (404), já no carrinho, na biblioteca (pulado com `CHK_ACEITA_JOGO_COMPRADO`), num Pix `aguardando_pagamento` não vencido, limite de 10.
    - `applyCoupon` normaliza com `trim().toUpperCase()` (com `CHK_CUPOM_CAIXA_ESPACO`, compara o texto cru), recusa `UMAVEZ` já usado (pulado com `CHK_UMAVEZ_REUTILIZAVEL`) e espera 8000 ms via `SLEEP` com `CHK_CUPOM_LENTO`.
  - Rotas da seção 5.9 do spec, tag "Carrinho e Checkout", exigem login: `GET /api/cart`, `POST /api/cart/items` (201), `DELETE /api/cart/items/{jogo_id}`, `POST /api/cart/coupon`, `DELETE /api/cart/coupon`.
- [ ] **Passo 1: Testes que falham:**
  - `pricing.spec.ts`:
    - `BEMVINDO10` sobre itens `[7990 sem promo, 4990 em promo]` → base 7990, desconto 799, total 12181;
    - só itens em promoção → `recusa` "Este cupom não vale para jogos em promoção."; com `acumulaPromo` → desconto sobre o subtotal;
    - `MENOS20` com base 9990 → recusa do mínimo; com base 10000 → desconto 2000;
    - `UMAVEZ` sobre `[x, y]` em que `x * 15` e `y * 15` terminam em `50` (procure 2 preços reais do catálogo, por exemplo dois de R$ 79,90): correto arredonda uma vez; `truncaPorItem` dá **1 centavo** a mais no total. Anote os 2 slugs no `bugs/README.md`;
  - `cart.e2e.spec.ts` (`qa_user`):
    - adicionar, listar, remover; 409 repetido; 409 na biblioteca; 409 no 11º; 404 jogo inexistente; 404 remover fora do carrinho;
    - `" bemvindo10 "` vale; `XPTO` → 422; `VERAO2025` → 422 expirado; aplicar outro troca;
    - Foco 2: com cupom aplicado sobre um item sem promoção, adicionar e depois remover itens até a base sumir → `aviso_cupom` uma vez e `cupom: null`;
    - Foco 2: avançar o relógio para depois de uma promoção muda `preco_vigente` e o total;
    - detalhe do jogo: `na_biblioteca` true para um jogo inicial, false para outro e false sem login;
  - `cart-bugs.e2e.spec.ts` (`checkout_bug_user`, e o `qa_user` com o mesmo roteiro como controle; com `BUGS_ENABLED=false` também sem bug): `CHK_CUPOM_ACUMULA_PROMO`, `CHK_TOTAL_CENTAVO`, `CHK_ACEITA_JOGO_COMPRADO` (add 201 e `na_biblioteca` false), `CHK_CUPOM_CAIXA_ESPACO`, `CHK_CUPOM_LENTO` (com `SLEEP` trocado por um espião que registra 8000).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- pricing cart`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** o mesmo e `test/catalog`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): carrinho e cupons com cálculo no servidor`

### Task 6: Checkout, pagamento e e-mails

**Arquivos:**
- Criar: `apps/api/src/commerce/checkout.service.ts`, `checkout.controller.ts`, `emails.ts`
- Modificar: `commerce.module.ts` (importar o módulo da caixa de e-mail)
- Teste: `apps/api/test/commerce/checkout.e2e.spec.ts`, `checkout-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Tasks 2, 4 e 5 (`CartService`, `priceCart`), `InboxService.send`.
- Produz:
  - `POST /api/checkout`:
    - cabeçalho `Idempotency-Key` obrigatório (1 a 100 caracteres; ausente → 422 com o campo `Idempotency-Key`);
    - corpo `checkoutRequestSchema`;
    - devolve `Order`, com **201** ao criar e **200** quando a chave já existe na sessão (o mesmo pedido, sem cobrar de novo).
  - `CheckoutService.checkout(session, key, body): Promise<{ order: Order; criado: boolean }>`, numa transação com `SELECT ... FOR UPDATE` na linha da sessão. Ordem:
    1. chave existente → devolve o pedido;
    2. validade não vencida em `now(session)` → senão 422 em `pagamento.validade` "Cartão vencido." (pulado com `CHK_VALIDADE_PASSADA`; o mês fora de 01–12 continua 422);
    3. parcelas permitidas por `installmentOptions(total)` → senão 422 em `pagamento.parcelas`;
    4. carrinho vazio → 409. Com `cartHoldUntil > agora real` e o bug `CHK_PAGAMENTO_DUPLICADO`, usa os itens e o cupom do último pedido pago (o "carrinho retido");
    5. reavalia o carrinho; `total_esperado` diferente do `total` → 409 com `{ carrinho: Cart }` como extensão do Problem Details;
    6. cria o pedido com `numero = GB-` + `orderSeq + 1` com 4 dígitos;
    7. cartão: mágico recusado → pedido `recusado`, 402 com a mensagem, carrinho mantido. Aprovado → `pago`, biblioteca com `skipDuplicates`, `CouponUse` do `UMAVEZ`, carrinho e cupom limpos, `cardOrdersPaid + 1`, e-mail "Pedido GB-XXXX confirmado";
    8. Pix → `aguardando_pagamento`, `pixCodigo` fictício (determinístico pelo id do pedido), `pixExpiraEm = agora + 30 min`, carrinho limpo, e-mail "Pague seu Pix: pedido GB-XXXX".
  - Bug `CHK_PAGAMENTO_DUPLICADO`, no passo 7: quando o `cardOrdersPaid` novo é par e o bug está ativo, o carrinho **não** é limpo; grava `cartHoldUntil = agora real + 3000 ms`. O pedido criado a partir do carrinho retido **não** incrementa `cardOrdersPaid` e limpa o `cartHoldUntil`. Depois da janela, a próxima leitura do carrinho o esvazia (se `cartHoldUntil` vencido, limpa itens e cupom e zera o campo).
  - Bug `CHK_STATUS_201_VIRA_200`: o controller responde 200 ao criar.
  - `emails.ts`: `orderConfirmedEmail(order)` e `pixPendingEmail(order)` → `OutgoingEmail`, com `sentAt = now(session)` e o link `/pedidos/{id}`.
  - O número do cartão nunca é gravado: só `cartaoFinal` (4 últimos). O CVV não é gravado.
- [ ] **Passo 1: Testes que falham:**
  - `checkout.e2e.spec.ts` (`qa_user`):
    - cartão aprovado: 201, `pago`, jogo na biblioteca, carrinho vazio, e-mail na caixa com o assunto exato;
    - mesma chave de novo → 200 com o mesmo `id`, 1 pedido só;
    - Foco 1: dois envios simultâneos com a mesma chave → 1 pedido; com chaves diferentes → 1 pedido e um 409 "Seu carrinho está vazio.";
    - recusado e saldo insuficiente → 402, pedido `recusado`, carrinho intacto, `UMAVEZ` não consumido;
    - Pix → 201, `aguardando_pagamento`, código e `expira_em` = agora + 30 min;
    - Foco 2: `total_esperado` antigo depois de avançar o relógio → 409 com o carrinho novo e nenhum pedido;
    - Foco 3: cada entrada estranha da lista → o status esperado;
    - `UMAVEZ` usado num pedido pago → aplicar de novo dá 409;
    - sem `Idempotency-Key` → 422; sem login → 401;
    - o banco não guarda o número completo do cartão (procure `4111111111111111` nas colunas de `orders`).
  - `checkout-bugs.e2e.spec.ts` (`checkout_bug_user`, com `qa_user` e `BUGS_ENABLED=false` como controle):
    - `CHK_VALIDADE_PASSADA`: validade no mês anterior → 201 `pago`;
    - `CHK_UMAVEZ_REUTILIZAVEL`: segundo pedido pago com `UMAVEZ` aceito;
    - `CHK_STATUS_201_VIRA_200`: 200 ao criar;
    - `CHK_PAGAMENTO_DUPLICADO`: 1ª compra por cartão + 2 envios → 1 pedido e 409; na 2ª compra, 2 envios de chaves diferentes em sequência → 2 pedidos `pago` com o mesmo total, biblioteca sem duplicata; um 3º envio depois da janela (relógio de `Date.now` simulado ou espera de 3 s) → 409 vazio; Pix na 2ª compra não duplica.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- checkout`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** A janela de 3 s lê a hora real por um provedor injetável (`REAL_NOW`, padrão `() => new Date()`), para o teste não precisar esperar.
- [ ] **Passo 4: Rodar** o mesmo. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): checkout com cartão fictício e Pix, idempotência e e-mails`

### Task 7: Pedidos e Pix

**Arquivos:**
- Criar: `apps/api/src/commerce/orders.service.ts`, `orders.controller.ts`
- Teste: `apps/api/test/commerce/orders.e2e.spec.ts`

**Interfaces:**
- Consome: Tasks 4 e 6.
- Produz:
  - `OrdersService.list(session): Promise<OrderSummary[]>`, do mais novo para o mais antigo por `createdAt` e depois `numero`;
  - `OrdersService.get(session, id): Promise<Order>`: 404 se não existe ou é de outra sessão (id que não é uuid também dá 404);
  - o status `expirado` é calculado na leitura: `aguardando_pagamento` com `pixExpiraEm <= now(session)`;
  - `OrdersService.confirmPix(session, id)`: só `aguardando_pagamento` não vencido; vira `pago`, biblioteca, `CouponUse` do `UMAVEZ` e e-mail de confirmação. Vencido → 409; já pago → 200 com o pedido, sem repetir efeitos; cartão → 409 "Este pedido não é Pix." (mensagem extra; registrar na doc da Task 1);
  - rotas `GET /api/orders`, `GET /api/orders/{id}` e `POST /api/orders/{id}/pix/confirm`, tag "Carrinho e Checkout";
  - bug `CHK_PEDIDO_SEM_DESCONTO`: o `GET /api/orders/{id}` remove o campo `desconto_cupom` da resposta. A lista não tem o campo, então não muda.
- [ ] **Passo 1: Testes que falham:**
  - lista com os 2 iniciais e o novo no topo;
  - detalhe com itens, preço pago e original, cupom, desconto e pagamento (`final: "1111"`);
  - Pix: confirmar → `pago` e biblioteca; avançar o relógio 30 min → `expirado`, e confirmar → 409; o jogo de um Pix expirado volta a poder entrar no carrinho;
  - Foco 5: sessão B não vê o pedido da sessão A (404) e tem biblioteca própria;
  - `checkout_bug_user`: o detalhe vem sem `desconto_cupom`; `qa_user` vem com ele.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- orders`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** todo o `test/commerce`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): histórico de pedidos e confirmação do Pix`

### Task 8: Carrinho no site (cabeçalho, detalhe e /carrinho)

**Arquivos:**
- Criar: `apps/web/src/commerce/api.ts`, `commerce/CartBadge.tsx`, `pages/CartPage.tsx`
- Modificar: `App.tsx`, `layout/Header.tsx`, `pages/GameDetailPage.tsx`, `presentation/ids.ts`, `pages/locator-policy.ts`
- Teste: `pages/CartPage.test.tsx`, `commerce/CartBadge.test.tsx`, `pages/GameDetailPage.test.tsx`

**Interfaces:**
- Consome: Tasks 2 e 5.
- Produz:
  - `commerce/api.ts`: `fetchCart`, `addToCart(jogoId)`, `removeFromCart(jogoId)`, `applyCoupon(codigo)`, `removeCoupon()`, `checkout(body, key)`, `fetchOrders`, `fetchOrder(id)`, `confirmPix(id)`, `fetchLibrary`, e a chave de query `CART_KEY = ["cart"]`. Toda mutação do carrinho grava a resposta em `CART_KEY` (`setQueryData`).
  - `presentation/ids.ts` ganha 5 ids com nomes neutros, iguais aos `presentationId` da Task 3: `EXPIRY_LOOSE` (validade), `BADGE_LAZY` (contador), `APPLY_QUIET` (cupom), `PAY_OPEN` (pagar) e `ERRORS_PLAIN` (erros).
  - `<CartBadge />` no cabeçalho, só logado: link "Carrinho" para `/carrinho` com a quantidade (`aria-label="Carrinho, N itens"`). Com `BADGE_LAZY`, a quantidade fica a do maior valor já mostrado nesta página até recarregar (remover não diminui; adicionar aumenta).
  - Cabeçalho logado ganha também "Pedidos" e "Biblioteca".
  - Detalhe: "Comprar" ativo com login; adiciona e mostra `role="status"` "Adicionado ao carrinho" com link "Ver carrinho"; vira "No carrinho" (desativado) se já está; "Na sua biblioteca" (desativado) se `na_biblioteca`. Sem login, leva a `/login?volta=/jogos/<slug>`. "Alugar" continua "Em breve".
  - `/carrinho` (exige login, `data-testid`): `carrinho-item-<slug>`, `carrinho-remover-<slug>`, `carrinho-cupom`, `carrinho-cupom-aplicar`, `carrinho-cupom-remover`, `carrinho-subtotal`, `carrinho-desconto`, `carrinho-total`, `carrinho-aviso`, `carrinho-vazio`, `carrinho-finalizar`. Erros do cupom em `role="alert"`. "Aplicar" mostra "Aplicando..." e fica desativado durante o envio, exceto com `APPLY_QUIET`.
  - `LOCATOR_POLICY`: `"/carrinho": "com_testid"`, `"/checkout": "sem_nada"`, `"/pedidos": "com_testid"`, `"/pedidos/:id": "com_testid"`, `"/biblioteca": "sem_nada"`.
- [ ] **Passo 1: Testes que falham:**
  - `CartBadge`: `"mostra a quantidade e atualiza ao remover"`; `"com a variação, remover não diminui; adicionar aumenta"`; `"anônimo não vê o carrinho"`;
  - `CartPage`: `"itens com promoção riscada e totais"`; `"remover atualiza o total"`; `"cupom aplicado, erro em alert e Remover"`; `"Aplicando... e botão desativado; com a variação, nada disso"`; `"aviso_cupom aparece"`; `"vazio mostra o link para jogos"`;
  - `GameDetailPage`: `"Comprar adiciona e vira No carrinho"`; `"na_biblioteca mostra Na sua biblioteca"`; `"anônimo vai para o login com volta"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Cart GameDetail`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): carrinho, cupom e botão Comprar`

### Task 9: Checkout no site

**Arquivos:**
- Criar: `apps/web/src/commerce/masks.ts`, `pages/CheckoutPage.tsx`
- Modificar: `App.tsx`
- Teste: `commerce/masks.test.ts`, `pages/CheckoutPage.test.tsx`

**Interfaces:**
- Consome: Tasks 2, 6 e 8.
- Produz:
  - `maskCpf`, `maskCard`, `maskExpiry`: formatam enquanto digita e aceitam colar com ou sem máscara.
  - `/checkout` (exige login, sem `data-testid`; carrinho vazio → redireciona a `/carrinho`):
    - resumo dos itens e totais;
    - aviso "Ambiente de treino: use só dados fictícios.";
    - grupo "Dados do comprador" com "Nome completo", "CPF" e "E-mail";
    - radiogroup "Forma de pagamento" com "Cartão de crédito" e "Pix";
    - com cartão: "Número do cartão", "Nome impresso no cartão", "Validade (MM/AA)", "CVV" e a lista "Parcelas" com as opções de `installmentOptions(total)`, no texto "3x de R$ 33,34 sem juros" (a 1ª parcela maior aparece como "1ª de R$ 33,36");
    - validação no cliente com `checkoutRequestSchema` e, para a validade, `isExpiryValid` com o `agora` do carrinho (a hora do relógio da sessão). Com `EXPIRY_LOOSE`, a tela não acusa a validade vencida;
    - erros: texto ao lado do campo, ligado por `aria-describedby`, `aria-invalid="true"`, e foco no primeiro campo com erro. Com `ERRORS_PLAIN`, os erros aparecem como texto solto, sem `aria-describedby` nem `aria-invalid` e sem mover o foco;
    - "Pagar": gera a `Idempotency-Key` (`crypto.randomUUID()`) **uma vez por tentativa** (nova só depois de uma resposta de erro), fica desativado com "Processando..." durante o envio. Com `PAY_OPEN`, não desativa e gera chave nova a cada clique;
    - 409 de preço: atualiza o resumo com o carrinho da resposta e mostra o aviso em `role="alert"`;
    - 402: mensagem em `role="alert"` e formulário mantido;
    - sucesso: invalida `CART_KEY` e a biblioteca, e navega a `/pedidos/{id}` com o estado "Compra concluída".
- [ ] **Passo 1: Testes que falham:**
  - `masks`: `"52998224725"` → `"529.982.247-25"`; `"4111111111111111"` → `"4111 1111 1111 1111"`; `"1230"` → `"12/30"`;
  - `CheckoutPage`:
    - `"campos vazios: erros ligados aos campos e foco no primeiro"`;
    - `"com ERRORS_PLAIN: erros sem aria e sem foco"`;
    - `"validade vencida acusada; com EXPIRY_LOOSE, não"`;
    - `"parcelas respeitam o mínimo de R$ 10,00"`;
    - `"Pagar desativa e manda a mesma chave; clique duplo envia uma vez"`;
    - `"com PAY_OPEN, clique duplo envia duas vezes com chaves diferentes"`;
    - `"402 mostra a mensagem"`; `"409 atualiza o resumo"`;
    - `"Pix envia sem dados de cartão e navega ao pedido"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Checkout masks`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): checkout com máscaras, parcelas e pagamento simulado`

### Task 10: Pedidos e biblioteca no site

**Arquivos:**
- Criar: `apps/web/src/pages/OrdersPage.tsx`, `OrderPage.tsx`, `LibraryPage.tsx`
- Modificar: `App.tsx`
- Teste: `pages/OrdersPage.test.tsx`, `OrderPage.test.tsx`, `LibraryPage.test.tsx`

**Interfaces:**
- Consome: Tasks 7 e 8.
- Produz:
  - `/pedidos` (`data-testid`: `pedidos-lista`, `pedido-<numero>`, `pedidos-vazio`): número, data, quantidade, total e status em português ("Pago", "Aguardando pagamento", "Recusado", "Expirado");
  - `/pedidos/:id` (`data-testid`: `pedido-numero`, `pedido-status`, `pedido-item-<slug>`, `pedido-subtotal`, `pedido-desconto`, `pedido-total`, `pedido-pagamento`, `pedido-pix-codigo`, `pedido-pix-copiar`, `pedido-pix-simular`, `pedido-concluido`):
    - "Compra concluída" em `role="status"` quando vem do checkout;
    - o desconto é **calculado** como `subtotal - total` (assim o `CHK_PEDIDO_SEM_DESCONTO` só aparece na API, como o spec diz);
    - Pix aguardando: código, "Copiar" (área de transferência, com "Copiado" em `role="status"`), prazo e "Simular pagamento";
    - 404: "Pedido não encontrado." e link para `/pedidos`;
  - `/biblioteca` (sem `data-testid`): lista com capa, nome e "Comprado em DD/MM/AAAA", cada item com link para o detalhe; vazia com "Você ainda não tem jogos" e link para `/jogos`.
- [ ] **Passo 1: Testes que falham:**
  - `"lista de pedidos com status em português"`;
  - `"detalhe: desconto calculado mesmo sem o campo desconto_cupom"`;
  - `"Pix: copiar e simular pagamento atualizam o status"`;
  - `"404 do pedido"`;
  - `"biblioteca lista e vazia"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Orders Order Library`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): pedidos, Pix simulado e biblioteca`

### Task 11: Fechamento

**Arquivos:** `apps/api/openapi.json`, `apps/api/test/openapi-meta.e2e.spec.ts` (rotas novas), `apps/api/test/no-leak.e2e.spec.ts` (rotas novas sem código de bug), `scripts/smoke.sh` (login do `qa_user` e `GET /api/library` com 2 itens), `README.md` (link "Carrinho e compra").

- [ ] **Passo 1: Testes que falham.**
  - `openapi-meta`: as rotas novas estão documentadas, com descrição, exemplos e os status 201, 200, 401, 402, 404, 409 e 422 onde se aplicam. Provar que falha com uma rota falsa.
  - `no-leak`: nenhuma resposta das rotas novas contém um código `CHK_` ou um sintoma.
- [ ] **Passo 2: Implementar** o export, o smoke e o README.
- [ ] **Passo 3: Verificação completa:**
  - `corepack pnpm test`, `lint`, `typecheck`, `format:check`, `openapi:check` e `build` + `check:bundle` (com os 12 códigos e sintomas novos): tudo verde;
  - `docker compose up --build -d` e `./scripts/smoke.sh`: "smoke OK";
  - no navegador:
    - `qa_user`: comprar com cartão em 3x e com Pix (simular), `BEMVINDO10` num carrinho misto, cartão recusado, avançar o relógio para vencer uma promoção e ver o 409, pedidos e biblioteca, reset;
    - `checkout_bug_user`: contador que não diminui, cupom lento sem "Aplicando...", validade vencida aceita, clique duplo na 2ª compra gerando 2 pedidos, erros sem anúncio (conferir na árvore de acessibilidade), comprar de novo um jogo da biblioteca;
    - sem erros de JavaScript.
- [ ] **Passo 4: Commit.** `chore: openapi, smoke e README da compra`
