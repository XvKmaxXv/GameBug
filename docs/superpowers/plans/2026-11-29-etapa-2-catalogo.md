# GameBug — Etapa 2 (Catálogo): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar o catálogo completo:
- 40 jogos com capas geradas;
- home, listagem com busca, filtros, ordenação e rolagem infinita;
- detalhe com galeria e avaliações;
- os 10 bugs da área nos usuários `visual_bug_user`, `slow_user` e `flaky_user` e no sorteio do `chaos_user`.

**Arquitetura:**
- Um módulo `catalog` na API: os dados fixos ficam em `catalog/data/`, são carregados no banco na subida e cacheados em memória. A busca, os filtros, a ordenação e a paginação rodam em TypeScript sobre os 40 jogos, porque a nota e o preço vigente dependem da sessão.
- Um `OptionalSessionGuard` para as rotas abertas.
- As avaliações da sessão ficam numa tabela com reset pela caixa de areia.
- No web:
  - as capas são SVG gerados no próprio site a partir do slug;
  - as páginas Home, Jogos e Detalhe;
  - um hook `useVariant` que só aplica variação de catálogo com login.

**Stack:** a mesma. Entra só uma dependência no web: `@radix-ui/react-slider`.

**Spec:** `docs/superpowers/specs/2026-11-29-etapa-2-catalogo-design.md`, que é a autoridade. Leia-o inteiro, junto com a seção 6 da Etapa 1, para os padrões de bug e de flags.

## Restrições globais

- Valem todas as restrições dos planos das Etapas 0 e 1 e do `CLAUDE.md`:
  - bugs só via `isActive(alvo, código, env)`;
  - bugs de frontend só por `presentationId`;
  - Problem Details, com validação → 422;
  - Swagger e `openapi.json` em dia;
  - `check:bundle` limpo;
  - sem atribuição do Claude nos commits;
  - migrações geradas offline com `prisma migrate diff` (veja o plano da Etapa 1).
- Os valores do spec, copiados:
  - 40 jogos, 8 gêneros, 4 plataformas e as classificações Livre/10/12/14/16/18;
  - preço de compra entre R$ 19,90 e R$ 299,90; pelo menos 3 jogos a exatamente R$ 100,00 e pelo menos 5 a R$ 100,00 ou mais;
  - 8 promoções de 1 a 7 dias e 5 destaques;
  - 3 a 8 avaliações fixas por jogo; pelo menos 2 jogos com média exatamente 4,5, e empates de nota;
  - `tamanho` de 1 a 48, padrão 12; busca de até 80 caracteres; `preco_max` de 0 a 300;
  - avaliações com nota inteira de 1 a 5 e comentário de 1 a 500 caracteres; 5 por página na tela;
  - atrasos dos bugs: busca **4000 ms** e avaliações **6000 ms**;
  - 503 na 3ª, 6ª, 9ª... listagem válida; duplicata na 2ª, 4ª... avaliação criada.
- Mensagens fixas: **"Jogo não encontrado."** (404), **"Você já avaliou este jogo."** (409), **"Serviço indisponível."** (título do 503, com o detalhe "Não foi possível carregar os jogos agora. Tente novamente.").
- Preços: o banco guarda centavos (inteiros) e a API devolve reais como `number` com 2 casas (`89.9`).
- Slugs fixos que os bugs usam: `estrela-de-ferro`, cuja capa troca pela de `vale-dos-ecos`.

## Foco de revisão

1. **Acentos e maiúsculas na busca** (`"AÇÃO"`, `"acao"`, `"  dragão  "`): mesmos resultados; busca de só espaços = sem busca. → teste na Tarefa 4.
2. **Parâmetros repetidos ou estranhos:**
   - `genero=acao&genero=acao` → sem duplicar jogos;
   - `genero=ACAO` → 422 (os ids são minúsculos);
   - `pagina=abc`, `tamanho=0` ou `tamanho=49` → 422;
   - `preco_max=100.5` → aceito.

   → teste na Tarefa 4.
3. **Promoção na virada:** com o relógio avançado exatamente até `início + duração`, a promoção já acabou (é `<` estrito); um segundo antes, ainda vale. → teste na Tarefa 4.
4. **Avaliação:**
   - nota 0, 6, 4.5 ou "5", ou comentário vazio, de 501 caracteres ou só com espaços → 422;
   - jogo inexistente → 404;
   - sem login → 401;
   - token vencido → 401, não anônimo.

   → teste na Tarefa 5.
5. **Rolagem infinita e "Tentar novamente":** um erro numa página do meio não perde os itens já carregados nem duplica itens ao repetir. → teste na Tarefa 8.

---

## Estrutura de arquivos

```
docs/produto/04-catalogo.md (novo), 90-guia-de-teste.md
packages/shared/src/catalog.ts                     schemas Zod de jogos, listagem, home, avaliações
apps/api/
  prisma/schema.prisma (+ migração catalog)
  src/catalog/data/games.ts, genres.ts, platforms.ts, reviews.ts   dados fixos
  src/catalog/catalog-seed.service.ts              carga idempotente na subida
  src/catalog/catalog.service.ts                   cache, preço vigente, nota, busca, filtros, ordem
  src/catalog/catalog.controller.ts                /games, /games/{id}, /genres, /platforms, /home
  src/catalog/reviews.service.ts, reviews.controller.ts
  src/catalog/catalog.module.ts
  src/common/sleep.ts                              SLEEP (injetável; os testes trocam)
  src/sessions/optional-session.guard.ts, session-auth.service.ts
  src/bugs/definitions/catalog.ts, packs.ts, active.ts, README.md
apps/web/src/
  catalog/cover.tsx                                capa e galeria em SVG a partir do slug
  catalog/api.ts                                   chamadas e tipos
  catalog/GameCard.tsx, Stars.tsx, Price.tsx
  presentation/ids.ts, useVariant.ts
  pages/GamesPage.tsx, GameDetailPage.tsx, HomePage.tsx
  components/Slider.tsx (Radix), Carousel.tsx, Gallery.tsx
```

---

### Tarefa 1: Documentação do catálogo (antes do código)

**Arquivos:** Criar `docs/produto/04-catalogo.md`; modificar `docs/produto/90-guia-de-teste.md` e `apps/web/src/pages/DocsPage.test.tsx`.

**Interfaces:**
- Produz: as regras, as mensagens e os critérios que as tarefas seguintes copiam.

- [ ] **Passo 1: Testes que falham** em `DocsPage.test.tsx`:
  - `"o índice lista Catálogo"`;
  - `"o guia diz o que cada usuário de tipo cobre e avisa das seeds"`: o guia contém `visual_bug_user`, `slow_user` e `flaky_user` com "catálogo", contém "Sem login não há bugs" e contém "versão do catálogo".
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- DocsPage`. Esperado: FAIL.
- [ ] **Passo 3: Escrever.** O `04-catalogo.md` cobre as seções 5.1 a 5.5 do spec, incluindo os critérios de ordenação, os desempates, a sessão opcional (o 401 com token inválido), as promoções (com ou sem login), as avaliações (uma por jogo, caixa de areia, reset) e os critérios "Dado / Quando / Então". Não cita bug nenhum. O guia é atualizado conforme a seção 7 do spec.
- [ ] **Passo 4: Rodar.** O mesmo comando, e `format:check`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `docs: regras do catálogo e guia de teste atualizado`

### Tarefa 2: Dados fixos, esquema e carga do catálogo

**Arquivos:**
- Criar:
  - `apps/api/src/catalog/data/{genres,platforms,games,reviews}.ts`
  - `apps/api/src/catalog/catalog-seed.service.ts`
  - `apps/api/src/catalog/catalog.module.ts`
  - `apps/api/prisma/migrations/<ts>_catalog/migration.sql`
- Modificar: `schema.prisma` e `app.module.ts`
- Teste: `apps/api/test/catalog/data.spec.ts`, `seed.spec.ts`

**Interfaces:**
- Produz:
  - `GENRES: readonly { id: string; nome: string }[]` com os ids `acao`, `aventura`, `rpg`, `estrategia`, `corrida`, `esporte`, `puzzle` e `terror`.
  - `PLATFORMS`, com os ids `pc`, `console`, `portatil` e `celular`.
  - `GAMES: readonly GameData[]`, em que `GameData` tem:
    - `id: number` (de 1 a 40), `slug`, `nome`, `generos: string[]`, `plataformas: string[]`;
    - `classificacao: "L" | "10" | "12" | "14" | "16" | "18"`;
    - `precoCentavos`, `aluguelCentavos: { d3; d7; d14 }`, `planos: ("basico" | "premium")[]`;
    - `lancamento: string` (ISO), `descricao`;
    - `promo: { precoCentavos; dias } | null`, `destaque: boolean`.
  - `FIXED_REVIEWS: readonly { gameId; autor; nota; comentario; data: string }[]`.
  - Modelos Prisma:
    - `Game`: os campos acima, mais `searchText`, que é nome e descrição normalizados (minúsculas, sem acentos);
    - `GameGenre`, `GamePlatform`, `FixedReview`;
    - `SessionReview`: `id`, `sessionId` (cascade), `gameId`, `autor`, `nota`, `comentario`, `createdAt` (no relógio do produto), com índice em `(sessionId, gameId)` e **sem** índice único, porque a duplicata do bug precisa gravar;
    - `TestSession` ganha `catalogListCalls Int @default(0)` e `reviewsCreated Int @default(0)`.
  - `CatalogSeedService.onModuleInit()`: faz upsert pelos ids fixos e é idempotente.

- [ ] **Passo 1: Testes que falham:**
  - `data.spec.ts`, para os invariantes do spec 5.1:
    - 40 jogos, com ids de 1 a 40 e slugs e nomes únicos;
    - todo jogo tem 1 ou 2 gêneros válidos e de 1 a 4 plataformas válidas;
    - preços entre 1990 e 29990 centavos;
    - pelo menos 3 jogos com exatamente 10000 e pelo menos 5 com 10000 ou mais;
    - 8 promoções, com `dias` de 1 a 7 e preço promocional menor que o normal;
    - 5 destaques;
    - de 3 a 8 avaliações fixas por jogo;
    - pelo menos 2 jogos com média arredondada igual a 4,5 e pelo menos um empate de nota arredondada entre jogos;
    - existem os slugs `estrela-de-ferro` e `vale-dos-ecos`;
    - nenhum nome contém palavras de uma lista curta de marcas reais (como `mario`, `zelda`, `halo`, `fifa`, `minecraft`, `pokemon`, `sonic`, `doom`).
  - `seed.spec.ts`:
    - `"carga cria 40 jogos com gêneros e plataformas"`;
    - `"rodar duas vezes não duplica"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- catalog`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** os dados (nomes inventados, em pt-BR), o schema, a migração offline, o `prisma generate` e a recriação do banco de teste.
- [ ] **Passo 4: Rodar a suíte da API.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): dados fixos do catálogo e carga idempotente`

### Tarefa 3: Bugs do catálogo, pacotes e seeds documentadas

**Arquivos:**
- Criar: `apps/api/src/bugs/definitions/catalog.ts`
- Modificar: `definitions/index.ts`, `packs.ts`, `active.ts` (`BugCode` com os 10 códigos) e `README.md`
- Teste: `apps/api/test/bugs/catalog-definitions.spec.ts`

**Interfaces:**
- Produz:
  - `CATALOG_BUGS`, com os 10 códigos e os tipos da tabela 6 do spec, todos com `area: "catalogo"` e `scope: "sessao"`, e sintomas únicos no padrão "Catálogo: ...".
  - Os 3 de frontend ganham `presentationId` aleatórios: `CAT_CAPA_TROCADA` = `"a83f20c6d1b94e57"`, `CAT_PRECO_CORTADO` = `"3d9e71b0c5a2f846"` e `CAT_ESTRELAS_ARREDONDADAS` = `"e6047bd29c13a5f8"`.
  - Pacotes:
    - `PACKS.visual = [CAT_CAPA_TROCADA, CAT_PRECO_CORTADO, CAT_ESTRELAS_ARREDONDADAS]`;
    - `PACKS.slow = [CAT_BUSCA_LENTA, CAT_AVALIACOES_LENTAS]`;
    - `PACKS.flaky = [CAT_LISTA_FALHA_INTERMITENTE, CAT_AVALIACAO_DUPLICADA]`.
  - `export const CHAOS_SEEDS: Readonly<Record<"CAT_FILTRO_PRECO_EXCLUSIVO" | "CAT_ORDEM_NOTA_DESEMPATE" | "CAT_TOTAL_ERRADO", string>>`, com seeds encontradas por busca (de `cat-0001` em diante) que sorteiam cada bug com `CHAOS_BUG_COUNT=5`.

- [ ] **Passo 1: Testes que falham:**
  - `"10 bugs do catálogo com sintomas únicos e escopo sessão"`;
  - `"pacotes visual, slow e flaky"`;
  - `"drawableCodes tem 14"`;
  - `"cada CHAOS_SEEDS sorteia o seu bug"`: `draw(seed, CATALOG.drawableCodes(), 5)` contém o código;
  - `"presentationIds dos 3 de frontend"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- bugs`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
  - As seeds saem de um laço temporário, e o resultado fica fixo no arquivo.
  - O gabarito do `README.md` ganha os 10 bugs e a tabela de seeds.
  - Os testes que comparam o sorteio com o catálogo real (o `chaos_user` da Etapa 1) passam a esperar o sorteio de 5 dentre 14.
- [ ] **Passo 4: Rodar a suíte da API.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): bugs do catálogo, pacotes dos usuários de tipo e seeds do chaos`

### Tarefa 4: Sessão opcional e API de catálogo (listagem, detalhe, opções, home)

**Arquivos:**
- Criar:
  - `apps/api/src/sessions/session-auth.service.ts`, `optional-session.guard.ts`
  - `apps/api/src/common/sleep.ts`
  - `apps/api/src/catalog/catalog.service.ts`, `catalog.controller.ts`
  - `packages/shared/src/catalog.ts`
- Modificar: `current-session.guard.ts` (passa a usar o `SessionAuthService`) e `catalog.module.ts`
- Teste: `apps/api/test/catalog/optional-session.e2e.spec.ts`, `games.e2e.spec.ts`, `catalog-bugs.e2e.spec.ts`

**Interfaces:**
- Produz:
  - `SessionAuthService.authenticate(req): Promise<TestSession | null | "invalid">`:
    - sem token → `null`;
    - token inválido, vencido ou de sessão morta → `"invalid"`;
    - token válido → a sessão (aplica prazos e marca atividade).
  - O `CurrentSessionGuard` lança 401 em `null` e em `"invalid"`. O `OptionalSessionGuard` lança 401 só em `"invalid"`, e com `null` deixa `req.session` indefinido.
  - `SLEEP = Symbol("SLEEP")`, com o provider padrão `(ms) => new Promise((r) => setTimeout(r, ms))`. Os testes trocam por um espião que só registra.
  - Schemas compartilhados:
    - `gamesQuerySchema`, com a tabela 5.2 do spec (`genero` aceita string ou array);
    - `gameSummarySchema`: `{ id, slug, nome, generos: {id,nome}[], plataformas: {id,nome}[], classificacao, preco, preco_promocional: number|null, em_promocao: boolean, nota: number|null, total_avaliacoes }`;
    - `gamesPageSchema`: `{ itens, pagina, tamanho, total, total_paginas }`;
    - `gameDetailSchema` = summary + `{ descricao, lancamento, aluguel: { dias_3, dias_7, dias_14 }, planos, promocao_termina_em: string|null, destaque }`;
    - `homeSchema`: `{ destaques, em_promocao, mais_bem_avaliados }`.
  - `CatalogService`:
    - `list(query, session | undefined)`, `detail(idOrSlug, session?)` e `home(session?)`;
    - preço vigente: com sessão, promoção ativa se `now(session) < startedAt + dias`; sem sessão, sempre ativa;
    - nota: das avaliações fixas, mais as da sessão (`SessionReview`), arredondada a 1 casa, ou `null` se não houver.
  - Os bugs moram aqui, via `isActive(session, …, env)`:
    - `CAT_BUSCA_LENTA`: `await sleep(4000)` antes de responder, quando a busca não é vazia;
    - `CAT_FILTRO_PRECO_EXCLUSIVO`: usa `<` em vez de `<=`;
    - `CAT_ORDEM_NOTA_DESEMPATE`: desempate por nome de Z a A;
    - `CAT_TOTAL_ERRADO`: `max(0, total - 1)`, com `total_paginas` calculado a partir dele;
    - `CAT_LISTA_FALHA_INTERMITENTE`: incrementa `catalogListCalls` atomicamente (`UPDATE … RETURNING`) só na listagem válida; se o total for múltiplo de 3, responde 503.
  - Rotas, todas com o `OptionalSessionGuard`: `GET /api/games`, `/api/games/{id}`, `/api/genres`, `/api/platforms` e `/api/home`.

- [ ] **Passo 1: Testes que falham:**
  - `optional-session.e2e.spec.ts`:
    - `"sem token: 200 anônimo"`;
    - `"token válido: sessão usada e atividade marcada"`;
    - `"token adulterado ou vencido (afeta_login 16 min) → 401"`;
    - `"cookie de sessão revogada → 401"`.
  - `games.e2e.spec.ts`, com o `qa_user` e anônimo:
    - `"padrão: 12 itens, total 40, total_paginas 4, destaques primeiro"`;
    - `"busca sem acento e sem diferenciar maiúsculas"` (Foco 1);
    - `"gênero repetido não duplica; dois gêneros = qualquer um"`;
    - `"plataforma"`;
    - `"preco_max=100 inclui os de exatamente 100"`;
    - `"promoção conta no preço vigente e na ordem por menor_preco"`;
    - `"cada ordem com desempate por nome"`;
    - `"nota desc com nota arredondada"`;
    - `"lancamento desc"`;
    - `"página além da última → itens []"`;
    - `"parâmetros inválidos → 422"` (Foco 2);
    - `"detalhe por id e por slug; inexistente → 404 Jogo não encontrado."`;
    - `"promoção: com relógio em início+dias exatos já acabou; 1 s antes vale"` (Foco 3; avançar em minutos e conferir pelo `promocao_termina_em`);
    - `"sem login: promoções sempre ativas e promocao_termina_em null"`;
    - `"home: 5 destaques, em_promocao por preço, 6 mais bem avaliados"`;
    - `"genres e platforms"`.
  - `catalog-bugs.e2e.spec.ts`, com cada bug ligado (o usuário de tipo, ou o `chaos_user` com a seed de `CHAOS_SEEDS`) e desligado (o `qa_user`, o anônimo e `BUGS_ENABLED=false`):
    - busca lenta: o espião de `SLEEP` registra 4000 só para o `slow_user` com busca;
    - filtro exclusivo;
    - desempate invertido;
    - total com 1 a menos;
    - 503 na 3ª e na 6ª listagem do `flaky_user`, a 4ª funciona, e um 422 não conta.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- catalog`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Swagger na tag "Catálogo", com exemplos, 200, 401, 404, 422 e 503 (este só na listagem).
- [ ] **Passo 4: Rodar a suíte da API** e `openapi:export`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): listagem, detalhe e home do catálogo com sessão opcional`

### Tarefa 5: Avaliações, caixa de areia e os bugs de avaliação

**Arquivos:**
- Criar: `apps/api/src/catalog/reviews.service.ts`, `reviews.controller.ts`
- Modificar: `catalog.module.ts` e `packages/shared/src/catalog.ts`
- Teste: `apps/api/test/catalog/reviews.e2e.spec.ts`

**Interfaces:**
- Produz:
  - `reviewSchema`: `{ id, autor, nota, comentario, data, da_sessao: boolean }`;
  - `reviewsPageSchema`: `{ itens, pagina, tamanho, total, total_paginas }`;
  - `createReviewSchema`: `{ nota: inteiro 1..5, comentario: string com trim de 1..500 }`;
  - `GET /api/games/{id}/reviews?pagina&tamanho` (sessão opcional; tamanho padrão 5): as da sessão e as fixas, da mais recente para a mais antiga;
  - `POST /api/games/{id}/reviews` (`CurrentSessionGuard`): 201 com a avaliação; 409 "Você já avaliou este jogo."; 404; 422;
  - o autor é o nome do usuário (o `name` da conta ou o username);
  - a `data` segue o relógio do produto;
  - um handler `"avaliacoes"` registrado no `SandboxRegistry`, que apaga as `SessionReview` da sessão e zera `catalogListCalls` e `reviewsCreated`;
  - os bugs:
    - `CAT_AVALIACOES_LENTAS`: `sleep(6000)` no GET;
    - `CAT_AVALIACAO_DUPLICADA`: incrementa `reviewsCreated` só depois de criar; se o total for par, grava uma segunda linha igual.

- [ ] **Passo 1: Testes que falham:**
  - `"lista fixas da mais recente; paginação 5"`;
  - `"criar: 201, aparece só para esta sessão, muda a nota média dela"`;
  - `"segunda no mesmo jogo → 409"`;
  - Foco 4: corpos inválidos dão 422, sem login dá 401, token vencido dá 401 e jogo inexistente dá 404;
  - `"reset apaga as avaliações da sessão e zera os contadores"`;
  - `CAT_AVALIACOES_LENTAS`: ligado (`slow_user`: o espião registra 6000) e desligado;
  - `CAT_AVALIACAO_DUPLICADA`: ligado (`flaky_user`: a 1ª grava uma, a 2ª grava duas, num outro jogo, e a média conta as duas) e desligado (`qa_user` e `BUGS_ENABLED=false`).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- reviews`. Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com o Swagger das duas rotas.
- [ ] **Passo 4: Rodar a suíte da API**, `openapi:export` e o `no-leak` (os parâmetros novos de rota `{id}` já têm valor de exemplo). Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): avaliações da sessão com caixa de areia`

### Tarefa 6: Capas SVG, card, estrelas, preço e variações com login

**Arquivos:**
- Criar:
  - `apps/web/src/catalog/cover.tsx`, `Stars.tsx`, `Price.tsx`, `GameCard.tsx`, `api.ts`
  - `apps/web/src/presentation/useVariant.ts`
- Modificar: `presentation/ids.ts`
- Teste: `catalog/cover.test.tsx`, `GameCard.test.tsx`, `presentation/useVariant.test.tsx`

**Interfaces:**
- Produz:
  - `coverRecipe(slug: string): { cores: [string, string, string]; forma: "ondas" | "picos" | "circulos" | "grade"; angulo: number }`: determinístico, a partir de um hash do slug.
  - `<GameCover slug nome variante?: 0 | 1 | 2 | 3 />`, um SVG com `role="img"` e `aria-label="Capa de {nome}"`; a variante 0 é a capa e de 1 a 3 são a galeria.
  - `ids.ts` ganha, com nomes neutros: `COVER_ALT = "a83f20c6d1b94e57"`, `PRICE_TIGHT = "3d9e71b0c5a2f846"` e `STARS_FLOOR = "e6047bd29c13a5f8"`.
  - `useVariant(id: string): boolean`: `false` se o `useAuth().status` não for `"logado"`; senão, o resultado de `hasVariant(id)`.
  - `<Stars nota />`: estrelas cheias, meia estrela quando a parte decimal é 0,5 ou mais, e o número ao lado. Com `STARS_FLOOR`, arredonda para baixo e não mostra a meia.
  - `<Price preco promocional? emPromocao />`: com `PRICE_TIGHT` e preço de 100 ou mais, usa a classe de largura fixa com `overflow-hidden` e `text-ellipsis`.
  - `<GameCard jogo />`: com `COVER_ALT` e slug `estrela-de-ferro`, desenha a capa de `vale-dos-ecos`.
  - `catalog/api.ts`: `fetchGames(params)`, `fetchGame(idOrSlug)`, `fetchHome()`, `fetchReviews(id, pagina)`, `postReview(id, body)`, `fetchGenres()` e `fetchPlatforms()`, todas sobre o `apiFetch`.

- [ ] **Passo 1: Testes que falham:**
  - `cover.test.tsx`: `"mesma receita para o mesmo slug, diferente entre slugs"` e `"SVG com aria-label"`;
  - `useVariant.test.tsx`: `"anônimo com flags guardadas → false"` e `"logado com o token certo → true"`;
  - `GameCard.test.tsx`:
    - `"estrelas 4,5 com meia; com STARS_FLOOR, 4 sem meia e o número 4,5 continua"`;
    - `"preço 120 normal; com PRICE_TIGHT cortado"`;
    - `"capa trocada só para estrela-de-ferro e só com COVER_ALT"`;
    - `"promoção: preço original riscado"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Os textos ficam em `pt-BR.ts`.
- [ ] **Passo 4: Rodar** test, lint e typecheck do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): capas SVG, card, estrelas e preço com variações de apresentação`

### Tarefa 7: Página de jogos (busca, filtros, ordenação e rolagem infinita)

**Arquivos:**
- Criar: `apps/web/src/pages/GamesPage.tsx`, `components/Slider.tsx`
- Modificar: `App.tsx`, `layout/Header.tsx` (o link "Jogos"), `pages/locator-policy.ts` e `apps/web/package.json` (`@radix-ui/react-slider`)
- Teste: `pages/GamesPage.test.tsx`

**Interfaces:**
- Consome: as Tarefas 4 e 6.
- Produz: `/jogos`, com `data-testid` (`jogos-busca`, `jogos-ordem`, `jogos-genero-<id>`, `jogos-plataforma`, `jogos-preco`, `jogos-limpar`, `jogos-contador`, `jogos-lista`, `jogos-card-<slug>`, `jogos-fim`, `jogos-erro`, `jogos-tentar-novamente`, `jogos-filtros-abrir`), com estes comportamentos:
  - estado na URL;
  - busca com espera de 300 ms;
  - `IntersectionObserver` numa sentinela, que carrega a próxima página e para quando ela vem com menos itens que o tamanho;
  - erro com "Tentar novamente", que refaz **só** a página que falhou;
  - "N jogos encontrados" a partir do `total`;
  - "Nenhum jogo encontrado" com "Limpar filtros";
  - no celular, os filtros num painel lateral (`role="dialog"`, com "Fechar");
  - o controle deslizante de 0 a 300, de 10 em 10, com o rótulo "Preço até R$ X" e aplicação ao soltar.
- `LOCATOR_POLICY` ganha `"/jogos": "com_testid"`, `"/jogos/:slug": "sem_nada"` e `"/": "sem_nada"`.

- [ ] **Passo 1: Testes que falham** (com `mockApi` e um `IntersectionObserver` simulado):
  - `"carrega 12 e o contador"`;
  - `"rolar carrega a 2ª página; página incompleta mostra Fim da lista"`;
  - `"busca espera 300 ms e vai para a URL"`;
  - `"marcar gênero e escolher plataforma refazem a lista"`;
  - `"vazio mostra Nenhum jogo encontrado e Limpar filtros zera a URL"`;
  - `"503 na 2ª página: mantém os 12, Tentar novamente busca de novo a 2ª e não duplica"` (Foco 5);
  - `"celular: botão Filtros abre o painel"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- GamesPage`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): página de jogos com busca, filtros, ordenação e rolagem infinita`

### Tarefa 8: Detalhe do jogo (galeria e avaliações)

**Arquivos:**
- Criar: `apps/web/src/pages/GameDetailPage.tsx`, `components/Gallery.tsx`
- Modificar: `App.tsx`
- Teste: `pages/GameDetailPage.test.tsx`

**Interfaces:**
- Produz `/jogos/:slug`, sem `data-testid`, com:
  - a galeria: a imagem grande, miniaturas como botões com `aria-pressed` e as setas "Imagem anterior" e "Próxima imagem";
  - as informações, com a classificação num selo;
  - o preço; com login e promoção, "Promoção termina em N dias", com N arredondado para cima;
  - os preços de aluguel e os planos;
  - "Comprar" e "Alugar" como `<button disabled>` com `title="Em breve"` e o texto "Em breve" visível;
  - as avaliações: um esqueleto (`aria-busy="true"`) enquanto carregam e "Ver mais avaliações";
  - o formulário: um radiogroup "Sua nota" com 5 opções ("1 estrela" a "5 estrelas"), o comentário com o contador "N/500" e "Enviar avaliação"; os erros 409 e 422 aparecem em `role="alert"`; sem login, "Entre para avaliar" vai para `/login?volta=/jogos/<slug>`;
  - 404: "Jogo não encontrado." e um link para `/jogos`.

- [ ] **Passo 1: Testes que falham:**
  - `"mostra dados, aluguel, planos e botões desativados"`;
  - `"galeria troca a imagem por miniatura e setas"`;
  - `"avaliações: esqueleto e depois lista; Ver mais carrega a próxima"`;
  - `"logado: envia avaliação e ela aparece no topo"`;
  - `"409 em role=alert"`;
  - `"anônimo: Entre para avaliar com volta"`;
  - `"404"`;
  - `"promoção termina em N dias só logado"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- GameDetailPage`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): detalhe do jogo com galeria e avaliações`

### Tarefa 9: Home (carrossel, promoções e mais bem avaliados)

**Arquivos:**
- Criar: `apps/web/src/components/Carousel.tsx`
- Modificar: `pages/HomePage.tsx`, `App.test.tsx` (a home deixa de dizer "Em construção") e `i18n/pt-BR.ts`
- Teste: `pages/HomePage.test.tsx`, `components/Carousel.test.tsx`

**Interfaces:**
- Produz:
  - `<Carousel itens intervaloMs=5000 />`: uma `section` com `aria-roledescription="carrossel"` e `aria-label="Destaques"`; cada slide com `aria-roledescription="slide"` e `aria-label="N de 5"`; as setas "Destaque anterior" e "Próximo destaque"; os indicadores como botões com `aria-current`; pausa com mouse ou foco.
  - A home mostra o carrossel, "Em promoção", "Mais bem avaliados" e "Ver todos os jogos".

- [ ] **Passo 1: Testes que falham:**
  - `Carousel`: `"avança sozinho a cada 5 s"` (com timers simulados), `"setas e indicadores"` e `"pausa com mouse e foco"`;
  - `HomePage`: `"três seções com os dados de /api/home"` e `"link Ver todos os jogos"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Home Carousel`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** test, lint, typecheck e build do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): home com carrossel, promoções e mais bem avaliados`

### Tarefa 10: Fechamento

**Arquivos:** `apps/api/openapi.json`, `apps/api/test/openapi-meta.e2e.spec.ts` (rotas novas), `scripts/smoke.sh` (`GET /api/games` responde com total 40), `README.md` (link "Catálogo").

- [ ] **Passo 1: Teste que falha.** `openapi-meta`: as rotas do catálogo estão documentadas, com descrição e respostas. Provar que ele falha com uma rota falsa.
- [ ] **Passo 2: Implementar** o export, o smoke e o README.
- [ ] **Passo 3: Verificação completa:**
  - `corepack pnpm test`, `lint`, `typecheck`, `format:check`, `openapi:check` e `build` + `check:bundle` (12 + 20 códigos e sintomas): tudo verde;
  - `docker compose up --build -d` e `./scripts/smoke.sh`: "smoke OK";
  - no navegador:
    - anônimo: home com carrossel, busca, filtros, controle deslizante, ordem, rolagem até o fim, detalhe com galeria e "Entre para avaliar";
    - `qa_user`: avaliar e conferir a média;
    - `visual_bug_user`: capa trocada, preço cortado e estrelas;
    - `flaky_user`: "Tentar novamente" na 3ª listagem;
    - celular (390 px): painel de filtros;
    - sem erros de JavaScript.
- [ ] **Passo 4: Commit.** `chore: openapi, smoke e README do catálogo`
