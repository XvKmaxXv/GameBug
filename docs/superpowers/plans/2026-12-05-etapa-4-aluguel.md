# GameBug — Etapa 4 (Aluguel): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar o aluguel completo:
- alugar por 3, 7 ou 14 dias com dia de início num calendário;
- aluguel pelo mesmo carrinho e checkout da compra, com troca de período e início;
- status calculado pelo relógio, renovação, bloqueio e "Jogar";
- biblioteca com abas "Comprados" e "Alugados";
- os 12 bugs do `rental_bug_user`, também no sorteio do `chaos_user`.

**Arquitetura:**
- As contas de data (dia de Brasília, cobertura, vencimento, dias restantes) são **funções puras** em `packages/shared/src/rental-dates.ts`, usadas pela API e pela tela.
- O item do carrinho e o item do pedido ganham `tipo` (`compra` ou `aluguel`) e os campos do aluguel. O `CartService`, o `priceCart`, o `CheckoutService` e o `OrdersService` da Etapa 3 passam a tratar os dois tipos.
- Um aluguel é uma linha de `Rental` por contratação. O vencimento é **gravado** ao criar e ao renovar (é aí que os bugs de data atuam). O **status** é calculado na leitura pelo `now(session)`.
- Um `RentalsService` novo, no módulo `commerce`, cuida de criar, renovar, listar, encerrar e dar acesso ("Jogar").
- No web: um `DateField` com calendário acessível (sem dependência nova), o painel "Alugar" no detalhe, os itens de aluguel no carrinho e no pedido, e as abas da biblioteca.

**Stack:** a mesma. Não entra dependência nova (o calendário é feito à mão, no padrão de grade de datas da WAI-ARIA).

**Spec:** `docs/superpowers/specs/2026-12-05-etapa-4-aluguel-design.md`, que é a autoridade. Leia-o inteiro, incluindo a seção 5.11. O spec da Etapa 3 e o código de `apps/api/src/commerce/` mostram os padrões que este plano estende.

## Restrições globais

- Valem todas as restrições dos planos das Etapas 0 a 3 e do `CLAUDE.md`:
  - bugs só via `isActive(alvo, código, env)`, com comentário `// ⚠️ Bug proposital (CÓDIGO): ...` no ponto do desvio;
  - bugs de frontend só por `presentationId`, via `useVariant`, com nomes neutros no web;
  - Problem Details, validação → 422; Swagger e `openapi.json` em dia; `check:bundle` limpo;
  - migrações geradas offline com `prisma migrate diff`;
  - datas de regra sempre por `now(session)`; sem atribuição do Claude nos commits.
- **Horário de Brasília = UTC−3 fixo** (sem horário de verão). "Hoje" é o dia de Brasília de `now(session)`. A meia-noite de Brasília do dia `AAAA-MM-DD` é `Date.UTC(a, m − 1, d, 3)`.
- Valores do spec, copiados:
  - períodos **3, 7, 14** dias, com os preços `aluguel3Centavos`, `aluguel7Centavos`, `aluguel14Centavos` do jogo, **sem promoção**;
  - início de **hoje** até **hoje + 30**; cobertura de `D` a `D + N − 1`; vence às **00:00 de `D + N`**;
  - renovação: último dia coberto no máximo **hoje + 60**;
  - estado inicial: pedido **`GB-0003`** pago, feito 5 dias antes do dia de hoje da sessão, com um aluguel de **3 dias** (expirado) e um de **7 dias** (ativo, vence em 2 dias); próximo pedido **`GB-0004`**;
  - atraso do `RNT_LISTA_LENTA`: **6000 ms**.
- Mensagens fixas (Problem Details `detail`), além das da Etapa 3:

| Situação | Status | Mensagem |
| --- | --- | --- |
| Aluguel de jogo comprado | 409 | "Você já tem este jogo." |
| Aluguel novo com aluguel ativo/agendado | 409 | "Você já aluga este jogo. Use a renovação." |
| Jogo no carrinho (qualquer tipo) | 409 | "Este jogo já está no carrinho." |
| `PATCH` em item de compra | 409 | "Só aluguéis têm período." |
| `PATCH` com `inicio` numa renovação | 409 | "A renovação não tem data de início." |
| Início antes de hoje | 422 (campo `inicio`) | "A data de início não pode ser no passado." |
| Início depois de hoje + 30 | 422 (campo `inicio`) | "Escolha um início em até 30 dias." |
| `dias` fora de 3/7/14 | 422 (campo `dias`) | "Escolha 3, 7 ou 14 dias." |
| Data com formato inválido | 422 (campo `inicio`) | "Data inválida." |
| Cupom num carrinho sem compra | 422 | "Este cupom não vale para aluguéis." |
| Início que passou, no checkout | 409 (com `carrinho`) | "A data de início de um aluguel já passou. Escolha outra." |
| Renovação passa do limite | 409 | "A renovação passaria do limite de 60 dias." |
| Renovar aluguel expirado (rota, checkout ou Pix) | 409 | "Este aluguel expirou. Alugue de novo." |
| Aluguel inexistente ou de outra sessão | 404 | "Aluguel não encontrado." |
| "Jogar" com aluguel agendado | 403 | "Seu aluguel começa em DD/MM/AAAA." |
| "Jogar" com aluguel expirado | 403 | "Seu aluguel expirou." |
| "Jogar" jogo que não está na biblioteca nem alugado | 404 | "Este jogo não está na sua biblioteca." |

- Os 12 códigos de bug: `RNT_VENCE_DIA_ANTES`, `RNT_VIRADA_UTC`, `RNT_RENOVA_DE_HOJE`, `RNT_EXPIRADO_JOGA`, `RNT_INICIO_PASSADO`, `RNT_PRECO_PERIODO`, `RNT_CUPOM_NO_ALUGUEL`, `RNT_DATA_FORMATO_US`, `RNT_TOTAL_NAO_ATUALIZA`, `RNT_CALENDARIO_SEM_TECLADO`, `RNT_LISTA_LENTA` e `RNT_DIAS_RESTANTES_NEGATIVO`.

## Foco de revisão

1. **Virada de dia, mês e ano no fuso de Brasília:** às 22:30 de Brasília de 31/12 (01:30Z de 01/01), "hoje" é 31/12: início 31/12 é aceito e 30/12 é recusado. Início 30/12 com 3 dias vence às 00:00 BRT de 02/01 (`2027-01-02T03:00:00Z`). → testes nas Tasks 2 e 5.
2. **Fronteira exata do vencimento:** com o relógio 1 s antes de `vence_em`, o aluguel está `ativo` e "Jogar" dá 200; em `vence_em`, está `expirado` e dá 403. O mesmo para `agendado` → `ativo` às 00:00 do dia de início. → teste na Task 7.
3. **Carrinho que envelhece:** um aluguel com início hoje fica no carrinho enquanto o relógio passa da meia-noite. O checkout dá 409 com o carrinho; um `PATCH` do `inicio` para o novo hoje resolve e o pagamento conclui. → teste na Task 6.
4. **Renovação concorrente:** dois `POST /api/checkout` simultâneos com chaves diferentes e uma renovação no carrinho estendem o aluguel **uma vez** (o segundo recebe 409 "Seu carrinho está vazio."). → teste na Task 6.
5. **Reset com aluguéis e renovações:** depois de alugar, renovar e comprar um jogo alugado, o reset volta aos 2 comprados, aos 2 aluguéis iniciais, a 3 pedidos e ao próximo número `GB-0004`. → teste na Task 4.

---

## Estrutura de arquivos

```
docs/produto/06-aluguel.md (novo), 05-carrinho-e-compra.md, 03-caixa-de-email.md, 90-guia-de-teste.md
packages/shared/src/rental-dates.ts                 contas de data puras (Brasília, cobertura, status, dias restantes)
packages/shared/src/commerce.ts                     schemas: item de aluguel, PATCH, renovação, Rental, biblioteca nova
apps/api/
  prisma/schema.prisma (+ migração rentals)
  src/bugs/definitions/rental.ts, index.ts, packs.ts, active.ts, README.md
  src/commerce/pricing.ts, cart.service.ts, cart.controller.ts      itens de aluguel, PATCH, cupom × aluguel
  src/commerce/rentals.service.ts, rentals.controller.ts             criar, renovar, listar, encerrar, jogar
  src/commerce/checkout.service.ts, orders.service.ts, emails.ts     aluguel no pagamento, no Pix e no e-mail
  src/commerce/initial-state.ts, library.controller.ts               GB-0003, reset, biblioteca nova
  src/catalog/catalog.service.ts                                     aluguel_atual no detalhe
apps/web/src/
  components/DateField.tsx, Calendar.tsx                             campo de data com calendário acessível
  commerce/api.ts                                                    chamadas novas e RENTALS_KEY
  commerce/RentPanel.tsx                                             painel "Alugar"/renovar do detalhe
  pages/GameDetailPage.tsx, CartPage.tsx, CheckoutPage.tsx, OrderPage.tsx, LibraryPage.tsx
  presentation/ids.ts                                                5 ids novos
```

---

### Task 1: Documentação do aluguel (antes do código)

**Arquivos:** Criar `docs/produto/06-aluguel.md`; modificar `docs/produto/05-carrinho-e-compra.md`, `03-caixa-de-email.md`, `90-guia-de-teste.md`, `apps/web/src/pages/DocsPage.test.tsx`.

**Interfaces:**
- Produz: as regras, mensagens e critérios que as tarefas seguintes copiam; os slugs dos 2 jogos dos aluguéis iniciais (`INITIAL_RENTAL_SLUGS`, usados na Task 4).

- [ ] **Passo 1: Testes que falham** em `DocsPage.test.tsx`:
  - `"o índice lista Aluguel"`;
  - `"o guia cobre o rental_bug_user, os aluguéis iniciais e o relógio"`: o guia contém `rental_bug_user`, `GB-0004`, "aluguel expirado" e "horário de Brasília".
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- DocsPage`. Esperado: FAIL.
- [ ] **Passo 3: Escrever.**
  - `06-aluguel.md` cobre as seções 5.1 a 5.11 do spec: regras, a tabela de mensagens acima, exemplos de datas (incluindo virada de mês), status, renovação, cruzamentos, biblioteca, "Jogar", as rotas e os critérios "Dado / Quando / Então". Não cita bug nenhum.
  - `05-carrinho-e-compra.md`: itens de aluguel no carrinho e no pedido, cupom × aluguel, a nova forma do `GET /api/library` (`{ comprados, alugados }`), o próximo pedido `GB-0004` e o `GB-0003` inicial.
  - `03-caixa-de-email.md`: o e-mail de pedido lista aluguéis com período e datas.
  - Guia (seção 8 do spec): os 2 jogos dos aluguéis iniciais pelo nome. Escolha agora 2 jogos de `catalog/data/games.ts` sem promoção, fora de `INITIAL_LIBRARY_SLUGS` e fora dos alvos dos bugs `CAT_*` (veja `bugs/README.md`), e use os mesmos na Task 4. Avisa que o sorteio do `chaos_user` passa a ter 38 bugs.
- [ ] **Passo 4: Rodar.** O mesmo comando e `format:check`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `docs: regras do aluguel e guia de teste atualizado`

### Task 2: Contas de data e schemas compartilhados

**Arquivos:**
- Criar: `packages/shared/src/rental-dates.ts`
- Modificar: `packages/shared/src/commerce.ts`, `packages/shared/src/catalog.ts`, `packages/shared/src/index.ts`
- Teste: `apps/api/test/commerce/rental-dates.spec.ts`

**Interfaces:**
- Produz, em `rental-dates.ts` (datas de dia sempre como texto `AAAA-MM-DD`):
  - `RENTAL_DAYS = [3, 7, 14] as const`; `type RentalDays = 3 | 7 | 14`;
  - `brasiliaDay(instante: Date): string`: o dia de Brasília do instante;
  - `addDays(dia: string, n: number): string`; `diffDays(a: string, b: string): number` (= `a − b` em dias);
  - `brasiliaMidnight(dia: string): Date`: `Date.UTC(a, m − 1, d, 3)`;
  - `parseDay(v: string): string | null`: aceita `AAAA-MM-DD` de uma data real (rejeita `2026-02-30`);
  - `formatDayBr(dia: string): string`: `DD/MM/AAAA`;
  - `rentalCoverage(inicio: string, dias: number): { ultimoDia: string; venceEm: Date }`: `ultimoDia = inicio + dias − 1`, `venceEm = brasiliaMidnight(inicio + dias)`;
  - `rentalStatus(r: { comecaEm: Date; venceEm: Date; encerradoEm: Date | null }, agora: Date): "agendado" | "ativo" | "expirado" | "encerrado"`: `encerrado` se `encerradoEm`; `agendado` se `agora < comecaEm`; `expirado` se `agora >= venceEm`; senão `ativo`;
  - `daysLeft(venceEm: Date, agora: Date): number`: `diffDays(brasiliaDay(venceEm), brasiliaDay(agora))` sem limite (o chamador zera fora do `ativo`; o bug `RNT_DIAS_RESTANTES_NEGATIVO` não zera).
- Produz, em `commerce.ts`:
  - `cartItemSchema` ganha `tipo: "compra" | "aluguel"`, `dias: 3|7|14 | null`, `inicio: string | null`, `ultimo_dia: string | null`, `renovacao_de: string | null` (id do aluguel renovado). Na renovação, `inicio` é `null` e `ultimo_dia` é o novo último dia;
  - `addCartItemSchema`: `{ jogo_id }` (compra, como antes) **ou** `{ jogo_id, tipo: "aluguel", dias, inicio }`, com as mensagens de 422 da tabela (`dias`, `inicio` com `parseDay`). A faixa hoje..hoje + 30 é conferida no servidor, que tem o relógio;
  - `patchCartItemSchema`: `{ dias?, inicio? }`, pelo menos um;
  - `renewSchema`: `{ dias }`;
  - `orderSchema.itens[]` ganha `tipo`, `dias`, `inicio`, `ultimo_dia` e `renovacao` (boolean), `null` nas compras;
  - `rentalSchema`: `{ id, jogo_id, slug, nome, status, inicio, ultimo_dia, comeca_em, vence_em, dias_restantes, encerrado_em, pedidos: { id, numero, tipo: "aluguel" | "renovacao", dias }[] }` (instantes em ISO com offset);
  - `librarySchema`: `{ comprados: LibraryItem[], alugados: Rental[] }`;
  - `playResponseSchema`: `{ jogo: string, iniciado_em: string }`.
- `gameDetailSchema` ganha `aluguel_atual: { id, status: "agendado" | "ativo", vence_em } | null` (`null` sem login).

- [ ] **Passo 1: Testes que falham** em `rental-dates.spec.ts`:
  - `brasiliaDay(2027-01-01T01:30Z)` → `"2026-12-31"`; `brasiliaDay(2027-01-01T03:00Z)` → `"2027-01-01"`;
  - `rentalCoverage("2026-12-05", 3)` → último `"2026-12-07"`, vence `2026-12-08T03:00Z`; `rentalCoverage("2026-12-30", 3)` → último `"2027-01-01"`, vence `2027-01-02T03:00Z`;
  - `rentalStatus` nas fronteiras: 1 ms antes de `venceEm` → `ativo`; em `venceEm` → `expirado`; antes de `comecaEm` → `agendado`; com `encerradoEm` → `encerrado`;
  - `daysLeft`: no último dia → 1; dois dias depois do vencimento → −2;
  - `parseDay("2026-02-30")` → null; `"05/12/2026"` → null;
  - `addCartItemSchema`: `dias: 5` → erro em `dias` "Escolha 3, 7 ou 14 dias."; `inicio: "2026-13-01"` → erro em `inicio` "Data inválida."; `{ jogo_id: 1 }` continua válido.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- rental-dates`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** e reexportar no `index.ts`. Para o typecheck da API seguir passando, preencha agora `aluguel_atual: null` no `CatalogService.detail`, e os campos novos do item (`tipo: "compra"` e nulos) no carrinho e no pedido.
- [ ] **Passo 4: Rodar.** O mesmo e `corepack pnpm typecheck`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(shared): contas de data do aluguel em Brasília e schemas`

### Task 3: Bugs do aluguel, pacote e seeds

**Arquivos:**
- Criar: `apps/api/src/bugs/definitions/rental.ts`
- Modificar: `bugs/definitions/index.ts`, `bugs/packs.ts`, `bugs/active.ts` (`BugCode`), `bugs/README.md`, `CHAOS_SEEDS` (se o teste acusar)
- Teste: `apps/api/test/bugs/rental-definitions.spec.ts`, `catalog-definitions.spec.ts`, `checkout-definitions.spec.ts`

**Interfaces:**
- Produz:
  - `RENTAL_BUGS: readonly BugDefinition[]` com os 12 códigos, área `"rental"`, escopo `"sessao"`, tipos e descrições da seção 7 do spec, e sintomas únicos começando por "Aluguel:" ou "Biblioteca:".
  - `frontend: true` com `presentationId` novo (16 hexadecimais aleatórios) só nos 5: `RNT_INICIO_PASSADO`, `RNT_DATA_FORMATO_US`, `RNT_TOTAL_NAO_ATUALIZA`, `RNT_CALENDARIO_SEM_TECLADO`, `RNT_LISTA_LENTA`.
  - `PACKS.rental` = os 12 (o perfil `rental_bug_user` já aponta para `"rental"`). `BugCode` com os 12.
- [ ] **Passo 1: Testes que falham:**
  - `"12 bugs do aluguel, todos sessao, com sintoma único"`;
  - `"os 5 de frontend têm presentationId distinto de todos os outros"`;
  - `"pacote rental = os 12"`;
  - `"o catálogo sorteável tem 38"` (troque o 26 dos testes existentes);
  - as seeds do README ainda sorteiam o bug que dizem (recalcule `CHAOS_SEEDS` e o README se o teste acusar).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- definitions`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** O README ganha a tabela dos 12, com como reproduzir cada um pelo `rental_bug_user` e pelo relógio (ex.: `RNT_VIRADA_UTC`: avançar até as 21:30 de Brasília do último dia do aluguel ativo inicial).
- [ ] **Passo 4: Rodar** todo o `test/bugs`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): catálogo de bugs do aluguel e pacote do rental_bug_user`

### Task 4: Esquema, aluguéis iniciais, biblioteca e reset

**Arquivos:**
- Criar: `prisma/migrations/<ts>_rentals/migration.sql`
- Modificar: `schema.prisma`, `commerce/initial-state.ts`, `commerce/library.controller.ts`
- Teste: `apps/api/test/commerce/initial-state.e2e.spec.ts`

**Interfaces:**
- Consome: Task 2 (`rentalCoverage`, `brasiliaDay`, `addDays`, `brasiliaMidnight`), Task 1 (slugs).
- Produz:
  - Enum `ItemType { compra aluguel }`.
  - `CartItem` ganha `tipo ItemType @default(compra)`, `dias Int?`, `inicio String?` (`AAAA-MM-DD`) e `rentalId String?` (renovação). A chave `(sessionId, gameId)` continua.
  - `OrderItem` ganha `tipo ItemType @default(compra)`, `dias Int?`, `inicio String?`, `ultimoDia String?`, `rentalId String?` (aluguel criado ou renovado).
  - `Rental` (`id` uuid, `sessionId` em cascade, `gameId`, `inicio String`, `comecaEm DateTime`, `venceEm DateTime`, `encerradoEm DateTime?`, `createdAt`), índice em `(sessionId, gameId)`.
  - `RentalOrder` (`rentalId`, `orderId`, `tipo` `"aluguel" | "renovacao"`, `dias`), chave `(rentalId, orderId)`.
  - `INITIAL_RENTAL_SLUGS: readonly [string, string]` (3 dias, 7 dias).
  - `ensureInitialized` cria também, para os usuários pré-cadastrados: o pedido `GB-0003` pago (cartão final `1111`, 1x, sem cupom), com `createdAt` = 12:00 de Brasília de `hoje − 5` e dois itens de aluguel com `inicio = hoje − 5` (3 e 7 dias), os 2 `Rental` (com `comecaEm = createdAt` do pedido e `venceEm` de `rentalCoverage`) e os `RentalOrder`; `orderSeq = 3`. "Hoje" = `brasiliaDay(now(session))`.
  - O reset `"compras"` apaga também `Rental` e `RentalOrder` da sessão.
  - `GET /api/library` → `{ comprados, alugados }` (os `alugados` vêm de `RentalsService.list`, da Task 7; nesta task, monte-os com uma função `toRental(rental, agora)` em `rentals.service.ts`, criado aqui só com `list(session)`).
- [ ] **Passo 1: Testes que falham:**
  - `"qa_user começa com 2 comprados, 2 aluguéis (expirado e ativo) e 3 pedidos"`: o de 3 dias `expirado`, o de 7 dias `ativo` com `dias_restantes` 2;
  - `"conta do cadastro começa vazia"` (sem aluguéis, `orderSeq` 0);
  - `"duas chamadas simultâneas à 1ª leitura não duplicam os aluguéis"`;
  - Foco 5: `"reset volta ao estado inicial"`: com um aluguel e uma renovação extras inseridos no banco, um aluguel encerrado e itens de aluguel no carrinho, o reset volta a 2 comprados, 2 aluguéis, 3 pedidos e `orderSeq = 3` na reinicialização;
  - `"estado inicial com o relógio avançado 10 dias antes da 1ª leitura usa o hoje do relógio"` (o ativo continua com 2 dias restantes).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- initial-state`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Gerar a migração com `prisma migrate diff`. Ajuste os testes da Etapa 3 que contam pedidos (`GB-0003` passa a ser o inicial) e a forma da biblioteca.
- [ ] **Passo 4: Rodar** todo o `test/commerce` e `test/schema.spec.ts`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): aluguéis iniciais, biblioteca com alugados e reset`

### Task 5: Carrinho com aluguel, PATCH, cupom e renovação

**Arquivos:**
- Modificar: `commerce/pricing.ts`, `cart.service.ts`, `cart.controller.ts`, `rentals.service.ts`
- Criar: `commerce/rentals.controller.ts` (só a rota de renovação nesta task)
- Teste: `apps/api/test/commerce/pricing.spec.ts`, `cart-rental.e2e.spec.ts`, `cart-rental-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Tasks 2, 3 e 4.
- Produz:
  - `priceCart` recebe itens `{ vigenteCentavos; emPromocao; aluguel: boolean }` e `opts` ganha `cupomNoAluguel: boolean`:
    - correto: base = itens de **compra** sem promoção; sem nenhum item de compra → `recusa` "Este cupom não vale para aluguéis."; com compras só em promoção → a recusa da Etapa 3;
    - `cupomNoAluguel` (bug `RNT_CUPOM_NO_ALUGUEL`): os aluguéis entram na base;
    - `acumulaPromo` e `truncaPorItem` (Etapa 3) só mexem nas compras.
  - Preço do item de aluguel: `aluguel{dias}Centavos`, `emPromocao: false`. Com `RNT_PRECO_PERIODO`, o de 14 dias usa `aluguel7Centavos`.
  - `CartService.add(session, body)`: compra como antes; aluguel confere, nesta ordem: jogo existe (404); já no carrinho (409); comprado (409 "Você já tem este jogo.", **sem** o pulo do `CHK_ACEITA_JOGO_COMPRADO`); aluguel `ativo`/`agendado` (409 "Você já aluga este jogo. Use a renovação."); Pix aguardando (409); limite de 10; `inicio` em hoje..hoje + 30 (422 nos dois lados; com `RNT_INICIO_PASSADO`, o passado é aceito, e o limite de 30 dias continua).
  - `CartService.patch(session, jogoId, body)`: 404 fora do carrinho; 409 em compra; 409 com `inicio` em renovação; mesmas validações de `dias` e `inicio`; renovação revalida o limite de 60 dias.
  - `RentalsService.renew(session, rentalId, dias)`: 404 de outra sessão; `expirado` → 409; `encerrado` → 409 "Este aluguel expirou. Alugue de novo." (mesma mensagem); limite de 60 dias (o novo último dia = último dia atual + `dias`; com `RNT_RENOVA_DE_HOJE`, = hoje + `dias` − 1) → 409; o jogo já no carrinho → 409; senão grava o item `tipo: aluguel`, `rentalId`, `dias`, `inicio: null` e devolve o carrinho.
  - O item do carrinho mostra `ultimo_dia`: novo aluguel = `rentalCoverage(inicio, dias).ultimoDia`; renovação = o último dia depois de pagar. **Os bugs de data não mudam o `ultimo_dia` do carrinho** (eles atuam ao gravar o aluguel, na Task 6).
  - Rotas: `POST /api/cart/items` (201, corpo novo), `PATCH /api/cart/items/{jogo_id}` (200), `POST /api/rentals/{id}/renew` (201 com o carrinho, tag "Aluguel").
- [ ] **Passo 1: Testes que falham:**
  - `pricing.spec.ts`: só aluguéis + `BEMVINDO10` → recusa de aluguéis; com `cupomNoAluguel` → desconto sobre os aluguéis; compra de 7990 sem promoção + aluguel → desconto 799 (o aluguel fica fora);
  - `cart-rental.e2e.spec.ts` (`qa_user`):
    - alugar 7 dias com início hoje → 201, `preco_vigente` = preço de 7 dias, `ultimo_dia` = hoje + 6;
    - cada linha da tabela de mensagens do carrinho (comprado, já aluga, já no carrinho, `dias` 5, início ontem, início hoje + 31, data `2026-02-30`);
    - Foco 1: com o relógio às 22:30 de Brasília (01:30Z), início = o dia de Brasília é aceito e o dia anterior é recusado;
    - `PATCH` troca dias e início e recalcula o total; `PATCH` de compra → 409; `PATCH` com `inicio` numa renovação → 409;
    - renovar o aluguel ativo inicial por 7 dias → 201 com o item de renovação e `ultimo_dia` = último dia atual + 7; renovar o expirado inicial → 409; renovar com `dias` que passa de hoje + 60 → 409;
    - aluguel de jogo em promoção cobra o preço de aluguel cheio;
  - `cart-rental-bugs.e2e.spec.ts` (`rental_bug_user`, com `qa_user` e `BUGS_ENABLED=false` como controle): `RNT_PRECO_PERIODO` (14 dias cobra o preço de 7), `RNT_CUPOM_NO_ALUGUEL` (cupom aceito num carrinho só de aluguéis), `RNT_INICIO_PASSADO` (início ontem → 201).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- pricing cart-rental`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** todo o `test/commerce`. Esperado: PASS (os testes de carrinho da Etapa 3 seguem iguais).
- [ ] **Passo 5: Commit.** `feat(api): aluguel no carrinho, troca de período e renovação`

### Task 6: Aluguel no checkout, no Pix e nos e-mails

**Arquivos:**
- Modificar: `commerce/checkout.service.ts`, `orders.service.ts`, `emails.ts`, `rentals.service.ts`
- Teste: `apps/api/test/commerce/checkout-rental.e2e.spec.ts`, `checkout-rental-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Tasks 4 e 5.
- Produz:
  - No `checkout`, depois de "carrinho vazio" e antes do "total mudou": para cada aluguel novo, `inicio < hoje` → 409 "A data de início de um aluguel já passou. Escolha outra." com `{ carrinho }` (pulado com `RNT_INICIO_PASSADO`); para cada renovação, aluguel `expirado` → 409; limite de 60 dias → 409.
  - `RentalsService.applyPaid(tx, session, order, itens, agora)`, chamado no pagamento aprovado (cartão) e no `confirmPix`:
    - aluguel novo → `Rental` com `inicio`, `comecaEm = inicio == hoje ? agora : brasiliaMidnight(inicio)` (e `agora` se `inicio < hoje` sob o bug ou se o Pix atravessou a meia-noite), `venceEm` por `rentalCoverage`, e o `RentalOrder` `"aluguel"`;
    - renovação → `venceEm = venceEm atual + dias` (em dias de calendário: `brasiliaMidnight(addDays(brasiliaDay(venceEm − 1 ms), dias + 1))`), `RentalOrder` `"renovacao"`;
    - compra de jogo com aluguel `ativo`/`agendado` → `encerradoEm = agora`.
  - Os bugs de data, aplicados ao gravar o `venceEm`:
    - `RNT_VENCE_DIA_ANTES`: o vencimento usa `dias − 1` (aluguel novo e renovação);
    - `RNT_VIRADA_UTC`: o vencimento é a meia-noite **UTC** do mesmo dia (`Date.UTC(a, m − 1, d)` em vez de às 03:00);
    - `RNT_RENOVA_DE_HOJE`: a renovação parte de hoje: `venceEm = brasiliaMidnight(hoje + dias)`.
  - `confirmPix`: renovação de aluguel que expirou antes da confirmação → 409 "Este aluguel expirou. Alugue de novo.", e o Pix continua aguardando.
  - `CHK_PAGAMENTO_DUPLICADO` (Etapa 3): na duplicata, o aluguel novo e a renovação **não** são aplicados de novo (um aluguel, sem dias a mais); o segundo pedido ganha só o `RentalOrder`.
  - `toOrder` preenche os campos novos do item; o e-mail "Pedido GB-XXXX confirmado" lista cada aluguel como "Aluguel — 7 dias, de 05/12/2026 a 11/12/2026" e cada renovação como "Renovação — 7 dias, até 14/12/2026".
- [ ] **Passo 1: Testes que falham:**
  - `checkout-rental.e2e.spec.ts` (`qa_user`):
    - carrinho misto (compra + aluguel com início hoje) pago no cartão → pedido com os dois itens, aluguel `ativo` com `comeca_em` = agora, e-mail com a linha do aluguel;
    - aluguel com início futuro → `agendado`;
    - Pix com aluguel: antes de confirmar não há aluguel; confirmar cria; Pix expirado não cria;
    - renovação paga → `vence_em` do aluguel inicial ativo + 7 dias; dois `RentalOrder`;
    - Foco 3: início hoje, relógio passa da meia-noite, checkout → 409 com o carrinho; `PATCH` do início e o checkout conclui;
    - Foco 4: dois checkouts simultâneos de chaves diferentes com uma renovação → 1 pedido e `vence_em` estendido uma vez;
    - renovação no carrinho de um aluguel que venceu → 409 no checkout; e no `confirmPix` → 409 e o pedido segue `aguardando_pagamento`;
    - comprar o jogo do aluguel ativo inicial → o aluguel fica `encerrado` e o jogo entra nos comprados;
  - `checkout-rental-bugs.e2e.spec.ts` (`rental_bug_user`, com `qa_user` e `BUGS_ENABLED=false` como controle):
    - `RNT_VENCE_DIA_ANTES`: aluguel de 3 dias com início `2026-12-05` vence `2026-12-07T03:00Z`;
    - `RNT_VIRADA_UTC`: vence `2026-12-08T00:00Z`;
    - `RNT_RENOVA_DE_HOJE`: renovar 7 dias o ativo inicial (2 dias restantes) → vence em hoje + 7, não em hoje + 9;
    - `checkout_bug_user` com `CHK_PAGAMENTO_DUPLICADO` e um aluguel na 2ª compra: 2 pedidos, 1 aluguel.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- checkout-rental`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** todo o `test/commerce`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): aluguel e renovação no checkout e no Pix`

### Task 7: Aluguéis, "Jogar" e detalhe do jogo

**Arquivos:**
- Modificar: `commerce/rentals.service.ts`, `rentals.controller.ts`, `library.controller.ts`, `catalog/catalog.service.ts`
- Teste: `apps/api/test/commerce/rentals.e2e.spec.ts`, `rentals-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Tasks 4, 5 e 6.
- Produz:
  - `RentalsService.list(session): Promise<Rental[]>`: ordem ativos (vencimento mais próximo primeiro), agendados (início mais próximo), expirados (mais recente primeiro), encerrados. `dias_restantes` = `daysLeft` no `ativo` e 0 nos outros (com `RNT_DIAS_RESTANTES_NEGATIVO`, `daysLeft` sem zerar nos expirados). Com `RNT_LISTA_LENTA`, espera 6000 ms via `SLEEP` antes de responder.
  - `RentalsService.get(session, id)`: 404 "Aluguel não encontrado." (id que não é uuid também).
  - `RentalsService.play(session, jogoId): Promise<{ jogo; iniciado_em }>`: comprado → 200; aluguel `ativo` → 200; senão 403 com a mensagem do `agendado`, se houver, ou do expirado mais recente; nada → 404. Com `RNT_EXPIRADO_JOGA`, um aluguel expirado dá 200.
  - Rotas, tag "Aluguel", exigem login: `GET /api/rentals`, `GET /api/rentals/{id}`, `POST /api/library/{jogo_id}/play` (tag "Biblioteca").
  - `CatalogService.detail` preenche `aluguel_atual` com login (o aluguel `ativo` ou `agendado` do jogo, ou `null`).
- [ ] **Passo 1: Testes que falham:**
  - `rentals.e2e.spec.ts` (`qa_user`):
    - lista com os 2 iniciais, na ordem certa, `dias_restantes` 2 e 0;
    - Foco 2: relógio 1 s antes do `vence_em` do ativo → `ativo` e "Jogar" 200; no `vence_em` → `expirado` e 403 "Seu aluguel expirou."; agendado → 403 "Seu aluguel começa em DD/MM/AAAA." e, às 00:00 do início, 200;
    - "Jogar" num comprado → 200; num jogo sem nada → 404;
    - alugar de novo um expirado cria outro aluguel; a lista mostra os dois; `aluguel_atual` aponta o novo;
    - sessão B não vê o aluguel da sessão A (404);
    - detalhe do jogo: `aluguel_atual` no ativo inicial, `null` no expirado e sem login;
  - `rentals-bugs.e2e.spec.ts` (`rental_bug_user`, com controles): `RNT_EXPIRADO_JOGA` (expirado inicial → 200), `RNT_DIAS_RESTANTES_NEGATIVO` (expirado inicial → −2), `RNT_LISTA_LENTA` (espião do `SLEEP` registra 6000).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- rentals`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** todo o `test/commerce` e `test/catalog`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): lista de aluguéis, Jogar e aluguel atual no detalhe`

### Task 8: Campo de data com calendário e painel "Alugar"

**Arquivos:**
- Criar: `apps/web/src/components/DateField.tsx`, `components/Calendar.tsx`, `commerce/RentPanel.tsx`
- Modificar: `commerce/api.ts`, `pages/GameDetailPage.tsx`, `presentation/ids.ts`, `i18n/pt-BR.ts`
- Teste: `components/DateField.test.tsx`, `commerce/RentPanel.test.tsx`, `pages/GameDetailPage.test.tsx`

**Interfaces:**
- Consome: Tasks 2, 5 e 7.
- Produz:
  - `presentation/ids.ts` ganha 5 ids com nomes neutros, iguais aos `presentationId` da Task 3: `DAYS_OPEN` (início), `DATE_ORDER` (formato), `TOTAL_LAZY` (total), `GRID_PLAIN` (calendário) e `LIST_QUIET` (lista).
  - `commerce/api.ts`: `addRental(jogoId, dias, inicio)`, `patchCartItem(jogoId, body)`, `renewRental(id, dias)`, `fetchRentals()`, `play(jogoId)`, `RENTALS_KEY = ["rentals"]`; `fetchLibrary` passa a devolver `{ comprados, alugados }`.
  - `<DateField label value onChange min max error />` (`value` em `AAAA-MM-DD`): campo de texto `DD/MM/AAAA` com máscara e um botão "Escolher data" que abre o `<Calendar>` num diálogo (padrão "Date Picker Dialog" da WAI-ARIA):
    - grade com `role="grid"`, dias com nome acessível completo ("5 de dezembro de 2026"), `aria-selected`, `aria-disabled` fora de `min`..`max`;
    - setas mudam o dia, Page Up/Down o mês, Enter escolhe, Esc fecha e devolve o foco ao botão; "Mês anterior" e "Próximo mês";
    - com `DAYS_OPEN`, os dias antes de `min` ficam habilitados; com `GRID_PLAIN`, a grade não trata teclado, os dias têm só o número como nome e os desativados não levam `aria-disabled`.
  - `<RentPanel jogo />` no detalhe (sem `data-testid`), com o título "Alugar <nome>":
    - radiogroup "Período" com "3 dias — R$ X", "7 dias — R$ Y", "14 dias — R$ Z", nada marcado;
    - `DateField` "Início", com hoje (de `cart.agora`) e `min` = hoje, `max` = hoje + 30;
    - texto "Vence em DD/MM/AAAA às 00:00";
    - erros da seção 5.3 do spec ao lado do campo, anunciados; erros 409/422 do servidor no campo ou em `role="alert"`;
    - "Adicionar ao carrinho" → `addRental`, grava `CART_KEY`, `role="status"` "Adicionado ao carrinho" com "Ver carrinho";
    - modo renovação (com `aluguel_atual`): "Alugado até DD/MM/AAAA", só o período, botão "Renovar" → `renewRental`.
  - Estados do "Alugar" no detalhe conforme a seção 5.3 do spec (comprado → desativado; no carrinho como aluguel → "No carrinho"; como compra → desativado com a dica). Sem login → `/login?volta=/jogos/<slug>`.
- [ ] **Passo 1: Testes que falham:**
  - `DateField`: `"digitar 05/12/2026 vira 2026-12-05"`; `"calendário por teclado: setas, Enter e Esc devolvendo o foco"`; `"dias fora da faixa desativados e anunciados"`; `"com DAYS_OPEN, ontem pode ser escolhido"`; `"com GRID_PLAIN, setas não movem e os dias não têm nome completo"`;
  - `RentPanel`: `"sem período mostra Escolha o período."`; `"vence em atualiza com período e início"`; `"adicionar manda dias e inicio e mostra o aviso"`; `"422 do servidor vai para o campo Início"`; `"modo renovação chama renewRental"`;
  - `GameDetailPage`: `"Alugar abre o painel"`; `"jogo comprado desativa Alugar"`; `"no carrinho como compra desativa Alugar com a dica"`; `"anônimo vai para o login"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- DateField RentPanel GameDetail`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): calendário acessível e painel de aluguel`

### Task 9: Aluguel no carrinho, no checkout e no pedido

**Arquivos:**
- Modificar: `apps/web/src/pages/CartPage.tsx`, `CheckoutPage.tsx`, `OrderPage.tsx`, `i18n/pt-BR.ts`
- Teste: `pages/CartPage.test.tsx`, `CheckoutPage.test.tsx`, `OrderPage.test.tsx`

**Interfaces:**
- Consome: Tasks 2, 5, 6 e 8 (`DateField`, `patchCartItem`, `TOTAL_LAZY`).
- Produz:
  - Item de aluguel no `/carrinho`: "Aluguel", "de DD/MM/AAAA a DD/MM/AAAA" (`carrinho-item-<slug>-datas`), lista "Período" (`carrinho-item-<slug>-periodo`) e `DateField` "Início" (`carrinho-item-<slug>-inicio`); renovação mostra "Renovação — até DD/MM/AAAA" sem o campo de início. Trocar chama `patchCartItem` e grava a resposta em `CART_KEY`; erros em `role="alert"`.
  - Com `TOTAL_LAZY`, o subtotal, o desconto e o total ficam os da carga da página até recarregar (o item muda; os totais não).
  - Checkout: o resumo mostra os aluguéis com período e datas; o 409 "A data de início de um aluguel já passou..." atualiza o resumo com o carrinho da resposta e mostra o aviso com link para o carrinho.
  - Detalhe do pedido: o item de aluguel mostra "Aluguel — 7 dias, de 05/12/2026 a 11/12/2026" (`pedido-item-<slug>-periodo`), e a renovação "Renovação — 7 dias, até 14/12/2026".
- [ ] **Passo 1: Testes que falham:**
  - `CartPage`: `"item de aluguel com datas, período e início"`; `"trocar o período chama PATCH e atualiza o total"`; `"com TOTAL_LAZY, o total não muda ao trocar o período"`; `"renovação sem campo de início"`;
  - `CheckoutPage`: `"resumo mostra o aluguel"`; `"409 de início passado atualiza o resumo e avisa"`;
  - `OrderPage`: `"item de aluguel e de renovação com período"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- CartPage CheckoutPage OrderPage`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): aluguel no carrinho, no checkout e no pedido`

### Task 10: Biblioteca com abas, "Jogar" e renovação

**Arquivos:**
- Modificar: `apps/web/src/pages/LibraryPage.tsx`, `i18n/pt-BR.ts`, `lib/dates.ts` (se precisar de um formatador de dia `AAAA-MM-DD`)
- Teste: `pages/LibraryPage.test.tsx`

**Interfaces:**
- Consome: Tasks 7 e 8 (`fetchRentals`, `play`, `renewRental`, `RentPanel` em modo renovação, `DATE_ORDER`, `LIST_QUIET`).
- Produz:
  - `/biblioteca` (sem `data-testid`) com abas (padrão "Tabs" da WAI-ARIA) "Comprados" e "Alugados". "Comprados" usa `fetchLibrary().comprados`; "Alugados" usa `fetchRentals` (`RENTALS_KEY`).
  - Item alugado: capa, nome, status em português ("Agendado", "Ativo", "Expirado", "Encerrado") e os textos da seção 5.7 do spec; botões "Jogar", "Renovar" (abre o `RentPanel` em modo renovação) e "Alugar de novo" (link para o detalhe).
  - "Jogar" (nas duas abas): chama `play`; sucesso → `role="status"` "Iniciando <nome>..."; 403/404 → a mensagem em `role="alert"`. Na lista, "Jogar" fica desativado quando o status não é `ativo` (comprados sempre ativo).
  - Datas dos aluguéis: `DD/MM/AAAA` pelo `formatDayBr`. Com `DATE_ORDER`, `MM/DD/AAAA` (só na aba "Alugados").
  - Carregando: "Carregando..." até a resposta. Com `LIST_QUIET`, a aba mostra "Você ainda não alugou jogos" enquanto carrega.
  - Vazias: "Você ainda não tem jogos" / "Você ainda não alugou jogos", com link para `/jogos`.
  - Depois de renovar ou "Alugar de novo" pago, o checkout já invalida `LIBRARY_KEY`; acrescente `RENTALS_KEY` às invalidações do sucesso do checkout e do Pix.
- [ ] **Passo 1: Testes que falham:**
  - `"abas Comprados e Alugados por teclado"`;
  - `"alugados com status e datas certas, na ordem da API"`;
  - `"Jogar no ativo mostra Iniciando; no expirado fica desativado"`;
  - `"403 do Jogar mostra a mensagem"`;
  - `"Renovar abre o painel de renovação"`;
  - `"com DATE_ORDER, datas em MM/DD/AAAA"`;
  - `"carregando; com LIST_QUIET, mostra vazio enquanto carrega"`;
  - `"vazias com link para jogos"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- LibraryPage`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): biblioteca com abas, Jogar e renovação`

### Task 11: Fechamento

**Arquivos:** `apps/api/openapi.json`, `apps/api/test/openapi-meta.e2e.spec.ts` (rotas novas), `apps/api/test/no-leak.e2e.spec.ts` (rotas novas, com o `rental_bug_user`), `scripts/smoke.sh` (a biblioteca do `qa_user` com 2 comprados e 2 alugados, pela forma nova), `README.md` (link "Aluguel").

- [ ] **Passo 1: Testes que falham.**
  - `openapi-meta`: as rotas novas e as alteradas (`POST`/`PATCH /api/cart/items`, `/api/rentals*`, `/api/library/{jogo_id}/play`, `GET /api/library`) estão documentadas, com descrição, exemplos e os status 200, 201, 401, 403, 404, 409 e 422 onde se aplicam. Provar que falha com uma rota falsa.
  - `no-leak`: com o `rental_bug_user` (12 bugs ligados), percorrer alugar, `PATCH`, renovar, checkout, lista, "Jogar" e biblioteca, conferindo o status de cada passo; nenhuma resposta contém um código `RNT_` ou um sintoma.
- [ ] **Passo 2: Implementar** o export, o smoke e o README.
- [ ] **Passo 3: Verificação completa:**
  - `corepack pnpm test`, `lint`, `typecheck`, `format:check`, `corepack pnpm --filter api openapi:check` e `build` + `check:bundle` (com os 12 códigos e sintomas novos): tudo verde;
  - `docker compose up --build -d` e `./scripts/smoke.sh`: "smoke OK";
  - no navegador:
    - `qa_user`: alugar com início hoje e com início futuro, o calendário por mouse e por teclado, carrinho misto com cupom, trocar período e início no carrinho, Pix com aluguel, avançar o relógio (agendado → ativo → expirado), renovar, comprar um jogo alugado, "Jogar" com e sem acesso, reset;
    - `rental_bug_user`: vencimento um dia antes, vencimento às 21:00, renovação que perde dias, expirado que joga, início no passado, preço de 14 dias errado, cupom no aluguel, datas MM/DD, total que não atualiza, calendário sem teclado (conferir na árvore de acessibilidade), lista lenta mostrando vazio;
    - `checkout_bug_user`: os bugs da Etapa 3 continuam iguais;
    - sem erros de JavaScript.
- [ ] **Passo 4: Commit.** `chore: openapi, smoke e README do aluguel`
