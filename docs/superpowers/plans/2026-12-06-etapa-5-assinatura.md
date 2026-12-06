# GameBug — Etapa 5 (Assinatura): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar a assinatura completa:
- planos Básico e Premium, com teste grátis de 7 dias;
- renovação mensal automática pelo relógio, com cobrança aprovada, recusada e `pendente`;
- upgrade proporcional, downgrade agendado, cancelamento, reativação, troca de cartão e "Pagar agora";
- acesso aos jogos do plano e os cruzamentos com compra e aluguel;
- a tela `/assinatura`, a aba "Do plano" e os 12 bugs do `subscription_bug_user`, também no sorteio do `chaos_user`.

**Arquitetura:**
- As contas de data e de valor da assinatura (próxima cobrança com dia âncora, dias do período, proporcional) são **funções puras** em `packages/shared/src/subscription-dates.ts`.
- Um módulo novo `apps/api/src/subscription/` tem o `SubscriptionService`, com o **alcance** (`catchUp`): ele trava a linha da assinatura (`FOR UPDATE`) e processa em ordem as datas de cobrança já chegadas. O status fica **gravado**, e só o alcance o muda com o tempo.
- O resultado dos cartões mágicos sai do `CheckoutService` para `apps/api/src/commerce/cards.ts`, usado pelo checkout e pela assinatura.
- O acesso aos jogos do plano é uma função do `SubscriptionService` (`planAccess`), consultada pelo "Jogar", pela biblioteca, pelo detalhe do jogo e pelas regras de aluguel do carrinho e do checkout.
- No web: `apps/web/src/subscription/` (API, formulário de cartão, comparativo, "Minha assinatura", diálogo, histórico) e a página `/assinatura`.

**Stack:** a mesma. Não entra dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-06-etapa-5-assinatura-design.md`, que é a autoridade. Leia-o inteiro. O spec e o código da Etapa 4 (`apps/api/src/commerce/rentals.service.ts`, `packages/shared/src/rental-dates.ts`) mostram os padrões que este plano estende.

## Restrições globais

- Valem todas as restrições dos planos das Etapas 0 a 4 e do `CLAUDE.md`:
  - bugs só via `isActive(alvo, código, env)`, com comentário `// ⚠️ Bug proposital (CÓDIGO): ...` no ponto do desvio;
  - bugs de frontend só por `presentationId`, via `useVariant`, com nomes neutros no web;
  - Problem Details, validação → 422; Swagger e `openapi.json` em dia; `check:bundle` limpo;
  - migrações geradas offline com `prisma migrate diff`;
  - datas de regra sempre por `now(session)`; sem atribuição do Claude nos commits;
  - nunca rodar dois processos de teste da API ao mesmo tempo no `db-test`.
- **Horário de Brasília = UTC−3 fixo.** Use `brasiliaDay`, `addDays`, `diffDays`, `brasiliaMidnight`, `formatDayBr` de `rental-dates.ts`.
- Valores do spec, copiados:
  - Básico `basico` **2990** centavos, Premium `premium` **4990**; jogos do plano pelo campo `planos` do jogo (Básico 10 jogos, Premium 20);
  - teste grátis **7 dias**: cobre hoje..hoje + 6, primeira cobrança às 00:00 de **hoje + 7**;
  - pendência: `encerrada` às 00:00 de **`pendente_desde` + 7**;
  - cartão mágico novo **`4000000000000341`**: aprova ao assinar, trocar o cartão e no upgrade; recusa ("Pagamento recusado pelo emissor.") em toda cobrança no cartão salvo (renovação e "Pagar agora");
  - proporcional do upgrade: `(4990 − 2990) × dias_restantes ÷ dias_no_periodo`, arredondado ao centavo com meio centavo para cima;
  - cobranças numeradas `AS-0001` por caixa de areia, fora dos pedidos `GB-XXXX`;
  - atraso do `SUB_ASSINAR_LENTO`: **6000 ms**.
- Mensagens fixas (Problem Details `detail`):

| Situação | Status | Mensagem |
| --- | --- | --- |
| Nunca assinou (`GET /api/subscription`) | 404 | "Você não tem assinatura." |
| Já tem assinatura não encerrada | 409 | "Você já tem uma assinatura." |
| Teste grátis já usado | 409 | "Você já usou o teste grátis." |
| Mesmo plano, nada agendado | 409 | "Você já está neste plano." |
| Mudar de plano em `pendente` | 409 | "Pague a cobrança pendente antes de mudar de plano." |
| Mudar de plano em `cancelada` | 409 | "Reative a assinatura antes de mudar de plano." |
| Cancelar `cancelada`/`encerrada` | 409 | "Esta assinatura já foi cancelada." |
| Reativar fora de `cancelada` | 409 | "Só uma assinatura cancelada pode ser reativada." |
| Trocar cartão em `encerrada` | 409 | "Esta assinatura terminou. Assine de novo." |
| "Pagar agora" fora de `pendente` | 409 | "Não há cobrança pendente." |
| Cartão recusado | 402 | "Pagamento recusado pelo emissor." / "Saldo insuficiente." |
| Cartão vencido | 422 (campo `cartao.validade`) / motivo na renovação | "Cartão vencido." |
| "Jogar" com `pendente` que cobriria o jogo | 403 | "Sua assinatura está com pagamento pendente." |
| "Jogar" jogo fora do plano atual | 403 | "Este jogo está no plano Premium." |
| "Jogar" jogo de plano sem assinatura | 403 | "Assine o plano Básico para jogar." / "Assine o plano Premium para jogar." |
| Alugar jogo incluso na assinatura | 409 | "Este jogo está incluso na sua assinatura." |

- Os 12 códigos de bug: `SUB_UPGRADE_SEM_PROPORCIONAL`, `SUB_DOWNGRADE_IMEDIATO`, `SUB_TESTE_REPETIDO`, `SUB_CANCELA_CORTA_ACESSO`, `SUB_ANCORA_DERIVA`, `SUB_TESTE_COBRA_CEDO`, `SUB_RECUSA_MANTEM_ACESSO`, `SUB_ALUGA_JOGO_DO_PLANO`, `SUB_SELO_PLANO_TROCADO`, `SUB_DIALOGO_SEM_FOCO`, `SUB_ASSINAR_LENTO`, `SUB_VALOR_EM_CENTAVOS`.
- `presentationId` dos 4 de frontend (já sorteados): `SUB_TESTE_REPETIDO` **`0142ee5596f7fe9b`**, `SUB_SELO_PLANO_TROCADO` **`335f532dbea07fe9`**, `SUB_DIALOGO_SEM_FOCO` **`c58f3173def4a423`**, `SUB_ASSINAR_LENTO` **`5730e2d02a1753a7`**. Nomes neutros no web: `TRIAL_OPEN`, `BADGE_SWAP`, `MODAL_PLAIN`, `CONFIRM_SLOW`.

## Foco de revisão

1. **Dia 31 e fevereiro:** assinar sem teste em 31/01/2027 → próximas cobranças 28/02, 31/03, 30/04 (e 29/02 em 2028). Avançar 3 meses de uma vez gera 3 cobranças em ordem, cada uma com a data de 00:00 do seu dia. → testes nas Tasks 2 e 4.
2. **Fronteira exata da cobrança:** 1 s antes das 00:00 de Brasília do dia de cobrança, nada é cobrado e o status segue `teste`; na meia-noite, a cobrança existe. O mesmo para `cancelada` → `encerrada` e para o 7º dia da pendência. → teste na Task 4.
3. **Alcance concorrente:** duas leituras simultâneas (`GET /api/subscription` e `GET /api/library`) depois de avançar 1 mês geram **uma** cobrança de renovação. Dois `POST /api/subscription` simultâneos criam uma assinatura (o outro recebe 409). → teste na Task 4.
4. **Downgrade agendado com renovação recusada:** com o `…0341`, a renovação muda o plano para Básico e grava a cobrança recusada de 29,90; "Jogar" um jogo só Premium responde "Este jogo está no plano Premium."; um do Básico, "Sua assinatura está com pagamento pendente."; trocar o cartão cobra 29,90. → teste na Task 5.
5. **Reset com assinatura:** depois de assinar, renovar e fazer upgrade, o reset apaga assinatura e cobranças, devolve o teste grátis e o `GET /api/subscription` volta a 404; o próximo número é `AS-0001`. → teste na Task 4.

---

## Estrutura de arquivos

```
docs/produto/07-assinatura.md (novo), 04-catalogo.md, 06-aluguel.md, 90-guia-de-teste.md
packages/shared/src/subscription-dates.ts           datas e valores puros (âncora, período, proporcional)
packages/shared/src/subscription.ts                 schemas: planos, assinatura, cobrança, pedidos de rota
packages/shared/src/commerce.ts, catalog.ts         do_plano na biblioteca, incluso_na_assinatura, filtro plano
apps/api/
  prisma/schema.prisma (+ migração subscriptions)
  src/bugs/definitions/subscription.ts, index.ts, packs.ts, active.ts, README.md
  src/commerce/cards.ts                             resultado dos cartões mágicos (checkout e assinatura)
  src/subscription/subscription.module.ts, subscription.service.ts, subscription.controller.ts, plans.controller.ts, rules.ts
  src/commerce/rentals.service.ts, cart.service.ts, checkout.service.ts, library.controller.ts
  src/catalog/catalog.service.ts                    incluso_na_assinatura e filtro plano
apps/web/src/
  subscription/api.ts, CardForm.tsx, PlanCards.tsx, MySubscription.tsx, CancelDialog.tsx, ChargesTable.tsx
  pages/SubscriptionPage.tsx, GameDetailPage.tsx, LibraryPage.tsx, GamesPage.tsx
  layout/Header.tsx, App.tsx, presentation/ids.ts
```

---

### Task 1: Documentação da assinatura (antes do código)

**Arquivos:** Criar `docs/produto/07-assinatura.md`; modificar `docs/produto/04-catalogo.md`, `06-aluguel.md`, `90-guia-de-teste.md`, `apps/web/src/docs/content.ts` (se o índice for montado ali), `apps/web/src/pages/DocsPage.test.tsx`.

**Interfaces:**
- Produz: as regras, mensagens e critérios que as tarefas seguintes copiam.

- [ ] **Passo 1: Testes que falham** em `DocsPage.test.tsx`:
  - `"o índice lista Assinatura"`;
  - `"o guia cobre o subscription_bug_user, o cartão 0341 e o relógio da assinatura"`: o guia contém `subscription_bug_user`, `4000 0000 0000 0341`, "teste grátis" e "50 bugs".
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- DocsPage`. Esperado: FAIL.
- [ ] **Passo 3: Escrever.**
  - `07-assinatura.md` cobre as seções 5.1 a 5.13 do spec: planos, datas com os exemplos (31/01 → 28/02 → 31/03; teste em 05/12 → cobrança em 12/12), status, alcance, cartões mágicos (com a regra do histórico), assinar, upgrade com o exemplo de R$ 6,67, downgrade, cancelar, reativar, trocar cartão, "Pagar agora", acesso e cruzamentos, telas, rotas, a tabela de mensagens acima e critérios "Dado / Quando / Então". Não cita bug nenhum.
  - `04-catalogo.md`: os planos dão acesso (link para a assinatura); o filtro `plano=basico|premium` em `GET /api/games` e em `/jogos?plano=`.
  - `06-aluguel.md`: alugar um jogo incluso na assinatura → 409; "Jogar" considera o plano.
  - Guia: linha do `subscription_bug_user` ("Bugs de assinatura: planos, cobrança, upgrade, downgrade, cancelamento (Etapa 5)"); seção "Assinatura e o relógio" (fim do teste, renovação, dia 31, pendência e o cartão `…0341`, cartão que vence); `4000 0000 0000 0341` na tabela de cartões mágicos; todos começam sem assinatura; aviso de que o sorteio do `chaos_user` passa a ter **50 bugs**.
- [ ] **Passo 4: Rodar.** O mesmo comando e `corepack pnpm format:check`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `docs: regras da assinatura e guia de teste atualizado`

### Task 2: Datas, valores e schemas compartilhados

**Arquivos:**
- Criar: `packages/shared/src/subscription-dates.ts`, `packages/shared/src/subscription.ts`
- Modificar: `packages/shared/src/commerce.ts` (biblioteca), `packages/shared/src/catalog.ts` (detalhe e filtro), `packages/shared/src/index.ts`
- Teste: `apps/api/test/subscription/subscription-dates.spec.ts`

**Interfaces:**
- Produz, em `subscription-dates.ts` (dias sempre `AAAA-MM-DD`):
  - `PLANS = ["basico", "premium"] as const`; `type Plan`; `PLAN_PRICE: Record<Plan, number>` = `{ basico: 2990, premium: 4990 }`; `PLAN_NAME` = `{ basico: "Básico", premium: "Premium" }`; `TRIAL_DAYS = 7`; `PENDING_DAYS = 7`;
  - `chargeDay(ano: number, mes: number, ancora: number): string`: o dia `min(ancora, último dia do mês)` (mês 1..12);
  - `nextChargeDay(dia: string, ancora: number): string`: `chargeDay` do mês seguinte ao de `dia`;
  - `periodDays(inicio: string, proxima: string): number` = `diffDays(proxima, inicio)`;
  - `remainingDays(hoje: string, proxima: string): number` = `diffDays(proxima, hoje)` (conta hoje);
  - `prorate(diferenca: number, restantes: number, total: number): number`: inteiro, meio centavo para cima, sem ponto flutuante: `Math.floor((2 * diferenca * restantes + total) / (2 * total))`;
  - `cheapestPlanFor(planos: readonly Plan[]): Plan | null`: `basico` se o jogo está no Básico, senão `premium`, senão `null`;
  - `planIncludes(plano: Plan, planosDoJogo: readonly Plan[]): boolean`.
- Produz, em `subscription.ts`:
  - `SUBSCRIPTION_STATUSES = ["teste", "ativa", "cancelada", "pendente", "encerrada"]`;
  - `planSchema`: `{ id, nome, preco, jogos_inclusos, teste_gratis_dias, teste_gratis_disponivel? }` (`teste_gratis_disponivel` só com login);
  - `subscriptionSchema` com os campos da seção 5.12 do spec (`proxima_cobranca: { data, valor, plano } | null`, `cartao: { final, validade }`, os opcionais como `null`);
  - `chargeSchema`: `{ id, numero, data, tipo: "assinatura"|"renovacao"|"upgrade"|"pendencia", plano, valor, status: "aprovada"|"recusada", motivo, cartao_final }`;
  - `subscriptionCardSchema`: `{ numero, nome, validade, cvv }` com as mesmas regras e mensagens do `pagamentoCartao` do checkout (extraia as partes comuns para não duplicar), sem `parcelas`;
  - `createSubscriptionSchema`: `{ plano, teste_gratis: boolean, cartao }`; `changePlanSchema`: `{ plano }`; `updateCardSchema`: `{ cartao }`; mensagem de `plano` inválido: "Escolha o plano basico ou premium.";
  - `subscriptionResultSchema`: `{ assinatura, cobranca: Charge | null }`.
- Produz, em `commerce.ts`: `librarySchema` ganha `do_plano: { acesso: boolean; jogos: { jogo_id, slug, nome }[] }`.
- Produz, em `catalog.ts`: `gameDetailSchema` ganha `incluso_na_assinatura: boolean` (`false` sem login); `gamesQuerySchema` ganha `plano?: Plan`.

- [ ] **Passo 1: Testes que falham** em `subscription-dates.spec.ts`:
  - `nextChargeDay("2027-01-31", 31)` = `"2027-02-28"`; `nextChargeDay("2027-02-28", 31)` = `"2027-03-31"`; `nextChargeDay("2028-01-31", 31)` = `"2028-02-29"`; `nextChargeDay("2026-12-15", 15)` = `"2027-01-15"`; `nextChargeDay("2027-03-31", 31)` = `"2027-04-30"`;
  - `periodDays("2027-01-31", "2027-02-28")` = 28; `remainingDays("2027-02-27", "2027-02-28")` = 1;
  - `prorate(2000, 10, 30)` = 667; `prorate(2000, 1, 30)` = 67; `prorate(2000, 30, 30)` = 2000; `prorate(1, 1, 2)` = 1 (meio centavo para cima);
  - `cheapestPlanFor(["basico","premium"])` = `"basico"`; `cheapestPlanFor(["premium"])` = `"premium"`; `cheapestPlanFor([])` = `null`;
  - `createSubscriptionSchema` recusa `plano: "gold"` com a mensagem acima e recusa `teste_gratis: "sim"`; `subscriptionCardSchema` aceita `4000 0000 0000 0341`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- subscription-dates`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** os dois arquivos e os campos novos. Os campos novos de biblioteca e detalhe podem quebrar a tipagem da API: preencha `do_plano: { acesso: false, jogos: [] }` e `incluso_na_assinatura: false` provisoriamente (a Task 6 liga de verdade).
- [ ] **Passo 4: Rodar** o teste, `corepack pnpm typecheck` e os testes do web (o schema da biblioteca mudou; ajuste os mocks em `apps/web/src/test`). Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(shared): datas, valores e schemas da assinatura`

### Task 3: Bugs da assinatura, pacote e seeds

**Arquivos:**
- Criar: `apps/api/src/bugs/definitions/subscription.ts`
- Modificar: `bugs/definitions/index.ts`, `bugs/packs.ts` (e o comentário "assinatura ainda vazio"), `bugs/active.ts` (`BugCode`), `bugs/README.md`, `CHAOS_SEEDS` (se o teste acusar), `apps/web/src/presentation/ids.ts`
- Teste: `apps/api/test/bugs/subscription-definitions.spec.ts`, os testes que contam o catálogo (`catalog-definitions.spec.ts`, `checkout-definitions.spec.ts`, `rental-definitions.spec.ts`)

**Interfaces:**
- Produz:
  - `SUBSCRIPTION_BUGS: readonly BugDefinition[]` com os 12 códigos, área `"subscription"`, escopo `"sessao"`, tipos e descrições da seção 7 do spec, severidades a critério, e sintomas únicos começando por "Assinatura:", "Biblioteca:" ou "Aluguel:";
  - `frontend: true` com os `presentationId` das Restrições globais só nos 4;
  - `PACKS.subscription` = os 12; `BugCode` com os 12;
  - em `ids.ts`: `TRIAL_OPEN`, `BADGE_SWAP`, `MODAL_PLAIN`, `CONFIRM_SLOW` com os ids correspondentes.
- [ ] **Passo 1: Testes que falham:**
  - `"12 bugs da assinatura, todos sessao, com sintoma único"`;
  - `"os 4 de frontend têm os presentationId do plano, distintos de todos os outros"`;
  - `"pacote subscription = os 12"`;
  - `"o catálogo sorteável tem 50"` (troque o 38 dos testes existentes);
  - as seeds do README ainda sorteiam o bug que dizem.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- definitions`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** O README ganha a tabela dos 12, com como reproduzir cada um pelo `subscription_bug_user` e pelo relógio (ex.: `SUB_TESTE_COBRA_CEDO`: começar o teste e avançar 6 dias até 00:00 de Brasília; `SUB_ANCORA_DERIVA`: avançar até um dia 31, assinar sem teste, avançar 2 meses e ler `proxima_cobranca`).
- [ ] **Passo 4: Rodar** todo o `test/bugs`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): catálogo de bugs da assinatura e pacote do subscription_bug_user`

### Task 4: Esquema, cartões, assinar, alcance e reset

**Arquivos:**
- Modificar: `apps/api/prisma/schema.prisma` (+ migração `subscriptions`), `apps/api/src/commerce/checkout.service.ts` (usa `cards.ts`), `apps/api/src/app.module.ts`
- Criar: `apps/api/src/commerce/cards.ts`, `apps/api/src/subscription/subscription.module.ts`, `subscription.service.ts`, `subscription.controller.ts`, `plans.controller.ts`, `rules.ts`
- Teste: `apps/api/test/subscription/subscribe.e2e.spec.ts`, `apps/api/test/subscription/catch-up.e2e.spec.ts`, `apps/api/test/subscription/subscribe-bugs.e2e.spec.ts`, `apps/api/test/schema.spec.ts` (se ele lista tabelas)

**Interfaces:**
- Consome: Task 2 (datas e schemas), Task 3 (`BugCode`).
- Produz:
  - Prisma: `Subscription` (`id`, `sessionId`, `plano`, `status` enum `SubscriptionStatus`, `statusAntesCancelar` (`teste`/`ativa`, null), `iniciadaEm`, `testeAte` (dia ou null), `periodoInicio` (dia), `proximaCobranca` (dia), `diaAncora` Int, `downgradePara` (null ou `basico`), `pendenteDesde` (dia ou null), `motivoRecusa`, `encerradaEm`, `cartaoFinal`, `cartaoValidade` (`MM/AA`), `cartaoRecusaRenovacao` Boolean) e `SubscriptionCharge` (`id`, `sessionId`, `subscriptionId`, `numero`, `data`, `tipo`, `plano`, `valorCentavos`, `status`, `motivo`, `cartaoFinal`), ambos com `onDelete: Cascade` da sessão;
  - `cards.ts`: `cardOutcome(numero: string): { recusaImediata: string | null; recusaRenovacao: boolean }` (os 2 cartões de recusa do checkout e o `…0341`) e `isCardExpiredOn(validade: string, dia: string): boolean`. O checkout passa a usar `cardOutcome` sem mudar comportamento;
  - `SubscriptionService`:
    - `catchUp(session: TestSession): Promise<SubscriptionRow | null>`: transação com `SELECT ... FOR UPDATE` na assinatura não encerrada da sessão; repete enquanto houver evento vencido (`teste`/`ativa` com `brasiliaMidnight(proximaCobranca) <= agora` → aplica o downgrade agendado e cobra; `cancelada` com o fim chegado → `encerrada`; `pendente` com `brasiliaMidnight(pendenteDesde + 7) <= agora` → `encerrada`). Cobrança no cartão salvo recusa se `cartaoRecusaRenovacao` ou se `isCardExpiredOn(cartaoValidade, dia)`; a data gravada é `brasiliaMidnight(dia)`. Aprovada: `periodoInicio = dia`, `proximaCobranca = nextChargeDay(dia, diaAncora)`;
    - `current(session): Promise<Subscription>` (404 sem nenhuma) e `subscribe(session, body): Promise<SubscriptionResult>`;
    - `toSubscription(row, agora)` e `toCharge(row)` para a resposta;
  - `rules.ts`: as mensagens da tabela das Restrições globais, exportadas como constantes;
  - rotas: `GET /api/plans` (sem login; com login, `teste_gratis_disponivel` = nenhuma assinatura na sessão), `GET /api/subscription`, `POST /api/subscription`, todas na tag "Assinatura", com exemplos e todos os status no Swagger;
  - reset: o `SandboxRegistry` ganha o registro `"assinatura"`, que apaga cobranças e assinaturas da sessão.
- [ ] **Passo 1: Testes que falham** em `subscribe.e2e.spec.ts` (`qa_user`, relógio posto num instante fixo como em `rentals.e2e.spec.ts`):
  - `GET /api/plans` sem login → 2 planos, Básico 29.9 com 10 jogos, Premium 49.9 com 20, `teste_gratis_dias` 7;
  - `GET /api/subscription` → 404 "Você não tem assinatura.";
  - assinar Premium com teste em 2026-12-05 12:00 BRT → 201, status `teste`, `teste_ate` `2026-12-11`, `proxima_cobranca` `{ data: "2026-12-12", valor: 49.9, plano: "premium" }`, `dia_ancora` 12, `cobranca` null, `cartao.final` `"1111"`;
  - assinar Básico sem teste em 2027-01-31 → `ativa`, `periodo_inicio` `2027-01-31`, `periodo_fim` `2027-02-27`, cobrança `AS-0001` de 29.9 `aprovada`;
  - de novo → 409 "Você já tem uma assinatura."; com `4000 0000 0000 0002` numa sessão nova → 402 e `GET` → 404 (inclusive com `teste_gratis: true`); validade passada → 422 em `cartao.validade` "Cartão vencido."; `plano: "gold"` → 422;
  - dois `POST` simultâneos → um 201 e um 409.
- [ ] **Passo 2: Testes que falham** em `catch-up.e2e.spec.ts`:
  - teste em 05/12: às 23:59:59 BRT de 11/12 → `teste` e nenhuma cobrança; às 00:00 de 12/12 → `ativa`, cobrança `renovacao` com `data` `2026-12-12T03:00:00.000Z`, `proxima_cobranca.data` `2027-01-12`;
  - Básico sem teste em 31/01/2027, avançar até 01/05/2027 → cobranças em 28/02, 31/03 e 30/04, nessa ordem de número, e `dia_ancora` continua 31;
  - assinatura com `…0341`: na 1ª renovação → `pendente`, `pendente_desde` = o dia, `motivo_recusa` "Pagamento recusado pelo emissor.", cobrança `recusada` no histórico; 7 dias depois, às 00:00 → `encerrada`;
  - cartão com validade `12/26` salvo em dezembro de 2026: a renovação de janeiro de 2027 recusa com "Cartão vencido.";
  - `GET /api/subscription` e `GET /api/plans` (com login) simultâneos depois de 1 mês → uma cobrança só;
  - reset: depois de assinar e renovar, `POST /api/test/reset` → `GET` 404, `teste_gratis_disponivel` true, nova assinatura sem teste gera `AS-0001`.
- [ ] **Passo 3: Testes que falham** em `subscribe-bugs.e2e.spec.ts` (`subscription_bug_user`), cada um conferindo também que o `qa_user` continua certo:
  - `SUB_TESTE_COBRA_CEDO`: a primeira cobrança é em hoje + 6 (`proxima_cobranca.data` e a cobrança às 00:00 desse dia);
  - `SUB_ANCORA_DERIVA`: 31/01 → 28/02 → 28/03 (a âncora passa a 28);
  - `SUB_TESTE_REPETIDO` (lado da API): assinar, cancelar, deixar encerrar e assinar de novo com teste → 201;
  - `SUB_ASSINAR_LENTO` (lado da API): `POST /api/subscription` demora ≥ 6000 ms (use timers falsos ou meça com folga);
  - `SUB_VALOR_EM_CENTAVOS`: `proxima_cobranca.valor` = 4990 no `GET /api/subscription` (o `POST` e o `/charges` continuam em reais).
- [ ] **Passo 4: Rodar.** `corepack pnpm --filter api test -- subscription`. Esperado: FAIL.
- [ ] **Passo 5: Implementar** o esquema e a migração (`prisma migrate diff`), `cards.ts`, o módulo, o serviço e as rotas. Os bugs entram no serviço com o comentário de bug proposital: `SUB_TESTE_COBRA_CEDO` no cálculo do fim do teste; `SUB_ANCORA_DERIVA` ao calcular a próxima cobrança (grava como âncora o dia efetivo); `SUB_TESTE_REPETIDO` na conferência do teste (só olha assinaturas não encerradas); `SUB_ASSINAR_LENTO` com `sleep` antes de responder; `SUB_VALOR_EM_CENTAVOS` só no `GET`.
- [ ] **Passo 6: Rodar** os testes desta task e `corepack pnpm --filter api test -- checkout` (o checkout trocou para `cards.ts`). Esperado: PASS.
- [ ] **Passo 7: Commit.** `feat(api): assinar, cobranças e renovação automática pelo relógio`

### Task 5: Mudar de plano, cancelar, reativar, cartão, "Pagar agora" e histórico

**Arquivos:**
- Modificar: `apps/api/src/subscription/subscription.service.ts`, `subscription.controller.ts`
- Teste: `apps/api/test/subscription/manage.e2e.spec.ts`, `apps/api/test/subscription/manage-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Task 4 (`catchUp`, `toSubscription`, `toCharge`, `cardOutcome`).
- Produz: `changePlan(session, plano)`, `cancel(session)`, `reactivate(session)`, `updateCard(session, cartao)`, `retry(session)`, `charges(session)`, e as rotas `PATCH`/`DELETE /api/subscription`, `POST /api/subscription/reactivate`, `PUT /api/subscription/card`, `POST /api/subscription/retry`, `GET /api/subscription/charges`. Toda rota chama `catchUp` antes.
- [ ] **Passo 1: Testes que falham** em `manage.e2e.spec.ts` (`qa_user`):
  - Básico sem teste em 01/12/2026 (período de 31 dias, próxima em 01/01/2027); em 22/12 (10 dias restantes) upgrade → 200, plano `premium`, cobrança `upgrade` de `prorate(2000, 10, 31)` = 6.45, `proxima_cobranca` `{ data: "2027-01-01", valor: 49.9, plano: "premium" }`;
  - o upgrade cobra o cartão **salvo** com a regra "ao assinar": com o `…0341` salvo, é aprovado; com o salvo vencido (validade `12/26`, upgrade em janeiro de 2027) → 402 "Cartão vencido." e nada muda;
  - upgrade em `teste` → plano trocado, `cobranca` null, `teste_ate` igual;
  - Premium `ativa`, downgrade → 200, `downgrade_para` `"basico"`, plano ainda `premium`; pedir `premium` → `downgrade_para` null, sem cobrança; downgrade de novo e avançar até a próxima cobrança → plano `basico`, cobrança de 29.9;
  - **Foco 4:** Premium com `…0341` e downgrade agendado → na renovação, plano `basico`, `pendente`, cobrança recusada de 29.9; `PATCH` → 409 "Pague a cobrança pendente antes de mudar de plano."; `PUT /card` com `4111…` → `ativa`, cobrança `pendencia` de 29.9, mesma `proxima_cobranca`;
  - mesmo plano → 409 "Você já está neste plano."; em `cancelada` → 409 "Reative a assinatura antes de mudar de plano.";
  - cancelar `ativa` → `cancelada`, `acesso_ate` = véspera da próxima, `proxima_cobranca` null, downgrade descartado; cancelar de novo → 409; reativar → `ativa` com as mesmas datas; reativar `ativa` → 409; cancelar e passar do fim → `encerrada`, sem cobrança nova; cancelar `pendente` → `encerrada` na hora;
  - `retry` em `pendente` com o `…0341` salvo → 402 e uma cobrança `pendencia` `recusada` a mais no histórico; `retry` em `ativa` → 409 "Não há cobrança pendente."; `PUT /card` com `…0002` em `pendente` → 402, cartão antigo mantido e **nenhuma** cobrança nova; `PUT /card` em `encerrada` → 409;
  - `GET /charges` → da mais nova para a mais antiga, com `numero`, `tipo`, `valor` em reais e `cartao_final`.
- [ ] **Passo 2: Testes que falham** em `manage-bugs.e2e.spec.ts` (`subscription_bug_user`):
  - `SUB_UPGRADE_SEM_PROPORCIONAL`: o upgrade do cenário acima cobra 20.0;
  - `SUB_DOWNGRADE_IMEDIATO`: o downgrade troca o plano na hora e `downgrade_para` fica null.
  - (O `SUB_CANCELA_CORTA_ACESSO` é testado na Task 6, pelo "Jogar".)
- [ ] **Passo 3: Rodar.** `corepack pnpm --filter api test -- manage`. Esperado: FAIL.
- [ ] **Passo 4: Implementar.** Cobrança com cartão digitado (assinar, upgrade, troca de cartão) só grava se aprovada; cobrança no cartão salvo (renovação, `retry`) grava sempre. O upgrade usa o cartão salvo com a regra "ao assinar" (só os 2 cartões de recusa recusam; o salvo nunca é um deles, então na prática aprova, menos se estiver vencido → 402 "Cartão vencido.").
- [ ] **Passo 5: Rodar** `corepack pnpm --filter api test -- subscription`. Esperado: PASS.
- [ ] **Passo 6: Commit.** `feat(api): upgrade, downgrade, cancelamento, reativação, cartão e histórico`

### Task 6: Acesso pelo plano e cruzamentos

**Arquivos:**
- Modificar: `apps/api/src/subscription/subscription.service.ts` (`planAccess`), `apps/api/src/commerce/rentals.service.ts` (`play`), `apps/api/src/commerce/library.controller.ts`, `apps/api/src/commerce/cart.service.ts` (alugar e renovar), `apps/api/src/commerce/checkout.service.ts` (aluguel e renovação no checkout), `apps/api/src/catalog/catalog.service.ts` (detalhe e filtro), módulos para injetar o `SubscriptionService` (evite dependência circular: o `SubscriptionModule` não importa o `CommerceModule`)
- Teste: `apps/api/test/subscription/access.e2e.spec.ts`, `apps/api/test/subscription/access-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Tasks 4 e 5.
- Produz:
  - `planAccess(session): Promise<{ plano: Plan | null; acesso: boolean; pendente: boolean }>` (chama `catchUp`): `acesso` em `teste`, `ativa`, `cancelada`; `pendente` em `pendente`;
  - "Jogar": depois de compra e aluguel ativo, e **antes** das mensagens de aluguel agendado/expirado só quando o jogo nunca foi alugado (as mensagens de aluguel têm prioridade se houve aluguel), o plano decide 200 ou as 403 da tabela; jogo fora de qualquer plano, não comprado e nunca alugado → 404;
  - `GET /api/library` com `do_plano` (jogos do plano em ordem de nome; `acesso` false em `pendente`; lista vazia sem assinatura com acesso nem pendente);
  - `GET /api/games/{id}` com `incluso_na_assinatura`; `GET /api/games?plano=` filtra pelos jogos do plano (Premium = 20);
  - alugar (carrinho, renovação e checkout) jogo incluso na assinatura com acesso → 409 "Este jogo está incluso na sua assinatura.".
- [ ] **Passo 1: Testes que falham** em `access.e2e.spec.ts` (`qa_user`):
  - sem assinatura: "Jogar" `rally-das-dunas` (Básico e Premium, nunca alugado) → 403 "Assine o plano Básico para jogar."; `cavaleiros-da-aurora` (só Premium) → "Assine o plano Premium para jogar."; `estrela-de-ferro` (nenhum plano) → 404;
  - Básico em teste: `rally-das-dunas` → 200; `cavaleiros-da-aurora` → 403 "Este jogo está no plano Premium."; `do_plano.jogos` com 10, `acesso` true; detalhe de `rally-das-dunas` com `incluso_na_assinatura` true;
  - alugar `rally-das-dunas` → 409 "Este jogo está incluso na sua assinatura."; renovar o aluguel inicial de `noite-sem-lua` (que está no Básico) → 409 com a mesma mensagem; aluguel de `rally-das-dunas` posto no carrinho **antes** de assinar → checkout 409 com a mesma mensagem;
  - `noite-sem-lua` (aluguel ativo e no plano) continua em "Alugados" e "Jogar" → 200; `arena-de-gelo` (comprado, só Premium) em "Comprados" e, com Premium, também em `do_plano`;
  - `pendente` (com `…0341`): `rally-das-dunas` → 403 "Sua assinatura está com pagamento pendente.", `do_plano.acesso` false, alugar `rally-das-dunas` é permitido;
  - `cancelada` dentro do período → 200; depois do fim → 403 "Assine o plano Básico para jogar.";
  - `reino-de-quartzo` (aluguel expirado, fora de planos) continua 403 "Seu aluguel expirou.";
  - `GET /api/games?plano=premium` → total 20; `plano=basico` → 10; `plano=gold` → 422.
- [ ] **Passo 2: Testes que falham** em `access-bugs.e2e.spec.ts` (`subscription_bug_user`):
  - `SUB_RECUSA_MANTEM_ACESSO`: em `pendente`, "Jogar" `rally-das-dunas` → 200;
  - `SUB_ALUGA_JOGO_DO_PLANO`: alugar `rally-das-dunas` com Básico ativo → 201 e o checkout paga;
  - `SUB_CANCELA_CORTA_ACESSO`: depois de cancelar, "Jogar" `rally-das-dunas` → 403 (a mensagem de sem assinatura), com a assinatura ainda `cancelada` e `acesso_ate` no futuro;
  - `RNT_EXPIRADO_JOGA` (com o `rental_bug_user`) não abre jogos de plano sem assinatura.
- [ ] **Passo 3: Rodar.** `corepack pnpm --filter api test -- access`. Esperado: FAIL.
- [ ] **Passo 4: Implementar.**
- [ ] **Passo 5: Rodar** toda a suíte da API (`corepack pnpm --filter api test`). Esperado: PASS (os bugs das Etapas 3 e 4 continuam iguais).
- [ ] **Passo 6: Commit.** `feat(api): acesso pelo plano e cruzamentos com compra e aluguel`

### Task 7: Página `/assinatura`: comparativo, formulário e assinar

**Arquivos:**
- Criar: `apps/web/src/subscription/api.ts`, `CardForm.tsx`, `PlanCards.tsx`, `apps/web/src/pages/SubscriptionPage.tsx`
- Modificar: `apps/web/src/App.tsx` (rota pública `assinatura`), `apps/web/src/layout/Header.tsx` (link "Assinatura"), `apps/web/src/i18n/pt-BR.ts`, `apps/web/src/pages/locator-policy.ts` (se lista as telas)
- Teste: `apps/web/src/pages/SubscriptionPage.test.tsx`, `apps/web/src/subscription/CardForm.test.tsx`

**Interfaces:**
- Consome: Task 2 (schemas), as rotas das Tasks 4 e 5.
- Produz:
  - `subscription/api.ts`: `PLANS_KEY`, `SUBSCRIPTION_KEY`, `CHARGES_KEY`; `fetchPlans`, `fetchSubscription` (404 → `null`), `subscribe`, `changePlan`, `cancelSubscription`, `reactivate`, `updateCard`, `retryCharge`, `fetchCharges`. Toda mutação invalida assinatura, cobranças, planos, biblioteca e detalhe de jogo;
  - `CardForm`: props `{ resumo: string; botao: string; onSubmit(cartao): Promise<void>; erroServidor?: Problem }`, React Hook Form + Zod com `subscriptionCardSchema`, máscaras de `commerce/masks.ts`, erros por campo vindos do 422 (`cartao.numero` etc.) e o 402 como alerta;
  - `PlanCards`: os 2 cartões do comparativo (seção 5.10), com `data-testid` `plano-basico`/`plano-premium`, `plano-<id>-preco`, `plano-<id>-assinar`, `plano-<id>-teste`, `plano-<id>-selo`.
- [ ] **Passo 1: Testes que falham:**
  - sem login: os 2 planos com "R$ 29,90/mês" e "R$ 49,90/mês", "10 jogos"/"20 jogos", "Ver os jogos do plano" com `href` `/jogos?plano=basico`; "Assinar" leva a `/login?volta=/assinatura`;
  - com login, sem assinatura: "Começar teste grátis de 7 dias" no Premium abre o formulário com o resumo "Teste grátis até DD/MM/AAAA, depois R$ 49,90/mês" (data do `agora` do servidor + 6); confirmar envia `{ plano: "premium", teste_gratis: true, cartao }` e mostra "Minha assinatura";
  - `teste_gratis_disponivel` false → o botão de teste some; com a variante `TRIAL_OPEN` ligada, continua;
  - assinante Premium → selo "Seu plano" no Premium; com `BADGE_SWAP`, no Básico;
  - 402 → alerta com o motivo; 422 → erro no campo;
  - `CONFIRM_SLOW` ligada → o botão "Confirmar assinatura" não fica desativado nem mostra "Assinando..." durante o envio; desligada → fica desativado com "Assinando...";
  - Header: link "Assinatura" para `/assinatura`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Subscription CardForm Header`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** os testes do web e `corepack pnpm --filter web lint`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): página de assinatura com comparativo e formulário`

### Task 8: "Minha assinatura", ações, diálogo e histórico

**Arquivos:**
- Criar: `apps/web/src/subscription/MySubscription.tsx`, `CancelDialog.tsx`, `ChargesTable.tsx`
- Modificar: `apps/web/src/pages/SubscriptionPage.tsx`, `apps/web/src/i18n/pt-BR.ts`
- Teste: `apps/web/src/subscription/MySubscription.test.tsx`, `CancelDialog.test.tsx`, `ChargesTable.test.tsx`

**Interfaces:**
- Consome: Task 7 (`subscription/api.ts`, `CardForm`).
- Produz: os blocos da seção 5.10 do spec, com `data-testid` em "Minha assinatura" (`assinatura-plano`, `assinatura-status`, `assinatura-proxima`, `assinatura-cartao`, `assinatura-downgrade`, um por botão) e no histórico (`cobranca-<numero>`); o diálogo sem `data-testid`.
- [ ] **Passo 1: Testes que falham:**
  - status em português ("Em teste grátis", "Ativa", "Cancelada", "Pagamento pendente"); "Próxima cobrança: R$ 49,90 em 12/12/2026"; cancelada → "Acesso até DD/MM/AAAA" e só "Reativar" e "Trocar cartão"; `downgrade_para` → "Muda para Básico em DD/MM/AAAA" e "Manter Premium";
  - "Mudar para Premium" pede confirmação mostrando o valor proporcional calculado com `prorate` e `remainingDays` (a partir do `agora` do servidor) e envia `PATCH { plano: "premium" }`;
  - pendente → o aviso "Não conseguimos cobrar a sua assinatura: <motivo>. Atualize o cartão até DD/MM/AAAA para não perder o acesso." (data = `pendente_desde` + 6), com "Pagar agora" e "Trocar cartão" (abre o `CardForm`);
  - diálogo: `role="dialog"`, `aria-modal`, título "Cancelar assinatura?", texto "Você mantém o acesso até DD/MM/AAAA.", foco no primeiro botão ao abrir, Tab preso, Esc fecha e o foco volta ao botão "Cancelar assinatura"; com `MODAL_PLAIN` ligada → sem `role="dialog"`, foco não entra e Esc não fecha;
  - histórico: linhas com número, data `DD/MM/AAAA`, descrição ("Assinatura Premium", "Renovação Básico", "Upgrade para Premium", "Pagamento da pendência Básico"), "R$ 6,45", "final 1111", "Aprovada" ou "Recusada: <motivo>"; vazio → "Nenhuma cobrança ainda.".
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- MySubscription CancelDialog ChargesTable`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** os testes do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): gerenciar assinatura, cancelar e histórico de cobranças`

### Task 9: Detalhe do jogo, aba "Do plano" e filtro do catálogo

**Arquivos:** Modificar `apps/web/src/pages/GameDetailPage.tsx`, `apps/web/src/commerce/RentPanel.tsx` (se o botão mora ali), `apps/web/src/pages/LibraryPage.tsx`, `apps/web/src/pages/GamesPage.tsx`, `apps/web/src/catalog/api.ts`, `apps/web/src/i18n/pt-BR.ts`; testes `GameDetailPage.test.tsx`, `LibraryPage.test.tsx`, `GamesPage.test.tsx`.

**Interfaces:**
- Consome: `incluso_na_assinatura`, `do_plano` e o filtro `plano` (Task 6); `play` de `commerce/api.ts`.
- [ ] **Passo 1: Testes que falham:**
  - detalhe: "Incluso no plano Básico" vira link para `/assinatura`; com `incluso_na_assinatura` → selo "Incluso na sua assinatura", botão "Jogar" (mostra "Iniciando <nome>...") e "Alugar" desativado com a dica "Este jogo está incluso na sua assinatura."; "Comprar" continua ativo;
  - biblioteca: aba "Do plano" com os jogos e "Jogar"; sem assinatura → "Você não tem uma assinatura ativa" e link para `/assinatura`; `acesso` false → aviso de pendência e "Jogar" desativado;
  - catálogo: `/jogos?plano=premium` envia `plano=premium` e mostra o filtro escolhido (um grupo de radio "Plano": Todos, Básico, Premium), que limpa junto com os outros filtros.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- GameDetail Library Games`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** os testes do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): jogos do plano no detalhe, na biblioteca e no catálogo`

### Task 10: Fechamento

**Arquivos:** `apps/api/openapi.json`, `apps/api/test/openapi-meta.e2e.spec.ts` (rotas novas), `apps/api/test/no-leak.e2e.spec.ts` (rotas novas, com o `subscription_bug_user`), `scripts/smoke.sh` (`GET /api/plans` com 2 planos e `GET /api/subscription` do `qa_user` → 404), `README.md` (link "Assinatura").

- [ ] **Passo 1: Testes que falham.**
  - `openapi-meta`: as rotas novas e alteradas (`/api/plans`, `/api/subscription*`, `GET /api/library`, `GET /api/games`, `GET /api/games/{id}`) estão documentadas, com descrição, exemplos e os status 200, 201, 401, 402, 403, 404, 409 e 422 onde se aplicam. Provar que falha com uma rota falsa.
  - `no-leak`: com o `subscription_bug_user` (12 bugs ligados), percorrer assinar, mudar de plano, cancelar, reativar, cartão, "Pagar agora", histórico, "Jogar", biblioteca e detalhe; nenhuma resposta contém um código `SUB_` ou um sintoma.
- [ ] **Passo 2: Implementar** o export, o smoke e o README.
- [ ] **Passo 3: Verificação completa:**
  - `corepack pnpm test`, `lint`, `typecheck`, `format:check`, `corepack pnpm --filter api openapi:check` e `build` + `check:bundle` (com os 12 códigos e sintomas novos): tudo verde;
  - `docker compose up --build -d` e `./scripts/smoke.sh`: "smoke OK";
  - no navegador:
    - `qa_user`: assinar com e sem teste, avançar o relógio até a primeira cobrança, upgrade com proporcional, downgrade agendado e "Manter Premium", cancelar (diálogo por teclado) e reativar, renovação recusada com o `…0341`, trocar o cartão pagando a pendência, "Jogar" um jogo do plano com e sem acesso, aba "Do plano", "Alugar" desativado num jogo do plano, filtro de plano no catálogo, reset;
    - `subscription_bug_user`: os 12 bugs, um por um, pelo gabarito;
    - `rental_bug_user` e `checkout_bug_user`: os bugs das Etapas 3 e 4 continuam iguais;
    - sem erros de JavaScript.
- [ ] **Passo 4: Commit.** `chore: openapi, smoke e README da assinatura`
