# GameBug — Etapa 6 (Área do usuário): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar a área do usuário:
- biblioteca com busca e ordenação na URL, e "Jogar" que abre a tela `/jogar/:slug` com o minijogo num iframe;
- perfil com dados, três preferências em toggles, avatar por upload, histórico em tabela paginada e o cartão do jogador em Shadow DOM;
- lista de desejos que se reordena arrastando (mouse, toque e teclado);
- responsividade das telas novas e os 12 bugs do `profile_bug_user`, também no sorteio do `chaos_user`.

**Arquitetura:**
- Quatro tabelas novas, todas da caixa de areia da sessão: `session_profiles`, `session_avatars`, `wishlist_items` e `wishlist_additions`. Sem linha de perfil, valem os padrões; o reset apaga as quatro.
- `apps/api/src/profile/`:
  - `ProfileState`, num módulo próprio (`ProfileStateModule`, como o `CommerceStateModule`), lê o perfil com os padrões. O catálogo (para o "Esconder jogos 18+") e a autenticação (para o `/api/auth/me`) o usam sem dependência circular.
  - `ProfileService`: perfil, preferências e avatar. O upload passa pelo `multer` (que já vem com o `@nestjs/platform-express`), em memória, com teto de 10 MB.
  - `HistoryService`: o histórico calculado na leitura (pedidos + cobranças + adições à lista).
- `apps/api/src/wishlist/`: a lista de desejos. A compra paga tira o jogo da lista dentro do `applyPaidEffects`, o ponto único do "pedido ficou pago" (cartão e Pix).
- No web:
  - `profile/` (API, formulário, toggles, avatar, histórico e o Custom Element `<gb-cartao-jogador>`);
  - `wishlist/` (API, lista com `@dnd-kit`, botão do detalhe);
  - `pages/PlayPage.tsx`, e o minijogo como segunda entrada do Vite (`apps/web/player/index.html`), servido em `/player/index.html`.

**Stack:** a mesma, mais:
- `@dnd-kit/core`, `@dnd-kit/sortable` e `@dnd-kit/utilities` no web;
- `@types/multer` (dev) na API.

**Spec:** `docs/superpowers/specs/2026-12-06-etapa-6-area-do-usuario-design.md`, que é a autoridade. Leia-o inteiro, inclusive a seção 11. O plano da Etapa 5 (`docs/superpowers/plans/2026-12-06-etapa-5-assinatura.md`) e o código dela mostram os padrões que este plano segue.

## Restrições globais

- Valem todas as restrições dos planos das Etapas 0 a 5 e do `CLAUDE.md`:
  - bugs só via `isActive(alvo, código, env)`, com comentário `// ⚠️ Bug proposital (CÓDIGO): ...` no ponto do desvio;
  - bugs de frontend só por `presentationId`, via `useVariant`, com nomes neutros no web;
  - Problem Details, validação → 422; Swagger e `openapi.json` em dia; `check:bundle` limpo;
  - migrações geradas offline com `prisma migrate diff` (veja o plano da Etapa 1);
  - datas de regra sempre por `now(session)`, em horário de Brasília (`brasiliaDay`, `formatDayBr` de `rental-dates.ts`);
  - sem atribuição do Claude nos commits.
- **Nunca rodar dois processos de teste da API ao mesmo tempo no `db-test`** (um `corepack pnpm --filter api test` por vez, nem em paralelo com outro agente).
- Tudo exige login (401 sem sessão). Telas novas sem login → `/login?volta=<tela>` (`RequireAuth`).
- Valores do spec, copiados:
  - nome de exibição: **2 a 40** caracteres depois de tirar os espaços das pontas; inicial = nome de usuário (teste) ou os **40 primeiros** caracteres do nome do cadastro;
  - bio: até **160** caracteres, contador "N/160";
  - preferências e padrões: `ofertas_email` **false**, `avisos` **true**, `esconder_18` **false**, `perfil_publico` **false**;
  - avatar: **PNG, JPEG ou WebP** pela assinatura do conteúdo, até **1 MB = 1.048.576 bytes**, tamanho conferido antes do tipo;
  - teto do envio: **10 MB = 10.485.760 bytes** → 413; nginx `client_max_body_size 11m` (hoje `5m`);
  - histórico: **10** linhas por página; padrão Data decrescente; ordenar por valor deixa as linhas sem valor por último nos dois sentidos; empate → data decrescente; `pagina` acima da última → 200 com `itens: []`;
  - lista de desejos: limite **30**; item novo no fim; compra paga remove, aluguel não;
  - usuários de teste começam com **3 linhas** no histórico (`GB-0001`, `GB-0002`, `GB-0003`); contas do cadastro, com 0;
  - minijogo: 1 ponto por clique, "Você venceu!" aos **10** pontos; mensagem `{ tipo: "pontuacao", pontos }`;
  - histórico em cartões abaixo de **640 px**; teste de celular em **390×844**.
- Mensagens fixas (Problem Details `detail`; nos 422, também em `errors[].mensagem` com o `campo`):

| Situação | Status | Campo | Mensagem |
| --- | --- | --- | --- |
| Nome de exibição fora de 2–40 | 422 | `nome_exibicao` | "O nome de exibição precisa ter de 2 a 40 caracteres." |
| Bio acima de 160 | 422 | `bio` | "A bio pode ter no máximo 160 caracteres." |
| Preferência não booleana | 422 | `preferencias.<chave>` | "A preferência precisa ser true ou false." |
| Sem arquivo | 422 | `arquivo` | "Escolha uma imagem." |
| Arquivo acima de 1 MB | 422 | `arquivo` | "A imagem deve ter no máximo 1 MB." |
| Arquivo que não é PNG/JPEG/WebP | 422 | `arquivo` | "Envie uma imagem PNG, JPEG ou WebP." |
| Corpo acima de 10 MB | 413 | — | "O arquivo passa do limite de envio (10 MB)." |
| `GET /api/profile/avatar` sem avatar | 404 | — | "Você não tem foto de perfil." |
| Jogo já comprado na lista | 409 | — | "Você já tem este jogo." (a constante `JA_NA_BIBLIOTECA`) |
| Jogo já na lista | 409 | — | "Este jogo já está na sua lista de desejos." |
| Lista cheia | 409 | — | "Sua lista de desejos está cheia (30 jogos)." |
| Jogo inexistente | 404 | — | "Jogo não encontrado." (`JOGO_NAO_ENCONTRADO`) |
| `DELETE` fora da lista | 404 | — | "Este jogo não está na sua lista de desejos." |
| `PUT /order` com outro conjunto | 422 | `jogo_ids` | "A lista enviada não corresponde à sua lista de desejos." |
| `ordem` do histórico inválida | 422 | `ordem` | "Ordem inválida: use data ou valor." |
| `direcao` do histórico inválida | 422 | `direcao` | "Direção inválida: use desc ou asc." |

- `pagina` usa o helper `inteiro("pagina", 1, null, 1)` de `packages/shared/src/catalog.ts` (exporte-o) e as mensagens dele. `jogo_id` não inteiro usa "jogo_id precisa ser um número inteiro" (a do carrinho).
- Os 12 códigos de bug: `PRF_ORDEM_NAO_SALVA`, `PRF_AVATAR_SEM_LIMITE`, `PRF_PREFERENCIA_NAO_PERSISTE`, `PRF_HISTORICO_VALOR_TEXTO`, `PRF_HISTORICO_PAGINA_REPETE`, `PRF_NOME_UM_CARACTERE`, `PRF_DESEJO_DUPLICADO`, `PRF_PROMO_IGNORADA`, `PRF_JOGO_TROCADO_NO_IFRAME`, `PRF_ARRASTAR_SEM_TECLADO`, `PRF_REMOVE_ITEM_ERRADO`, `PRF_HISTORICO_TRANSBORDA`.
- `presentationId` dos 4 de frontend (sorteados para este plano) e os nomes neutros no web:
  - `PRF_JOGO_TROCADO_NO_IFRAME`: **`11c165c5d5a9db04`**, `FRAME_SHIFT`;
  - `PRF_ARRASTAR_SEM_TECLADO`: **`fadf36623d9ce194`**, `HANDLE_PLAIN`;
  - `PRF_REMOVE_ITEM_ERRADO`: **`29d902a8d626f81d`**, `ROW_NEXT`;
  - `PRF_HISTORICO_TRANSBORDA`: **`8abdcd97eaec7fea`**, `TABLE_WIDE`.
- Localizadores (seção 6 do spec):
  - sem `data-testid`: `/perfil` (inclusive o cartão), `/jogar/:slug`, o minijogo, e a busca e a ordenação da biblioteca;
  - com `data-testid`: `/lista-de-desejos` e o cabeçalho (`header-perfil`, `header-lista-desejos`; o `header-usuario` continua, agora com o nome de exibição).
- Decisões deste plano sobre o que o spec não fixa:
  - **`capa`:** o item de `GET /api/wishlist` **não tem** o campo `capa`, porque a capa é desenhada no navegador a partir do `slug` (`GameCover`), como em todo o site.
  - **`/api/auth/me`:** `nome_exibicao` e `tem_avatar` ficam dentro de `usuario`.
  - **`GET /api/profile`:** `usuario` é o nome de usuário (teste) ou `null`, e `email` é o e-mail da conta ou `null`.
  - **Status no histórico:** a API manda os códigos (`pago`, `aguardando_pagamento`, `recusado`, `expirado`, `aprovada`, `recusada`), e a tela traduz como em `/pedidos`.

## Foco de revisão

1. **Corridas na lista de desejos:** dois `POST /api/wishlist` simultâneos do mesmo jogo → um 201 e um 409 "Este jogo já está na sua lista de desejos."; com 29 itens, dois jogos diferentes ao mesmo tempo → um 201 e um 409 de lista cheia. A trava é a linha da sessão (`FOR UPDATE`). → teste na Task 5.
2. **Paginação estável com empates:** adições feitas no mesmo instante (relógio congelado) têm a mesma data. Percorrer todas as páginas do `qa_user` dá cada linha uma vez só, na mesma ordem em duas leituras, nas quatro combinações de ordem e direção. → teste na Task 6.
3. **Upload pelas bordas:**
  - exatamente 1.048.576 bytes de PNG → 200; um byte a mais → 422 de tamanho;
  - texto com nome `.png` e tipo `image/png` → 422 de tipo; JPEG enviado como `foto.txt`/`text/plain` → 200 com `Content-Type: image/jpeg` no `GET`;
  - corpo JSON, multipart sem arquivo ou com o arquivo em outro campo → 422 "Escolha uma imagem.".
  → testes na Task 4.
4. **Só a compra paga tira da lista:** cartão recusado e Pix aguardando não tiram; o Pix confirmado tira; aluguel pago não tira; um pedido misto tira só os comprados. → teste na Task 5.
5. **Reset com tudo mexido:** depois de editar nome e bio, ligar `esconder_18`, enviar avatar e adicionar 3 jogos à lista, `POST /api/test/reset` deixa:
  - o perfil nos padrões, o avatar em 404 e `GET /api/games` com total 40;
  - a lista vazia e o histórico com as 3 linhas iniciais;
  - o `/api/auth/me` com `nome_exibicao` = nome de usuário e `tem_avatar` false.
  → teste na Task 6.

---

## Estrutura de arquivos

```
docs/produto/08-area-do-usuario.md (novo), 01-autenticacao.md, 04-catalogo.md, 05-carrinho-e-compra.md,
  06-aluguel.md, 07-assinatura.md, 90-guia-de-teste.md
packages/shared/src/profile.ts                     perfil, preferências, avatar (limites), histórico
packages/shared/src/wishlist.ts                    item, adicionar, reordenar, limite
packages/shared/src/auth.ts, catalog.ts            me (nome_exibicao, tem_avatar), na_lista_desejos, inteiro()
apps/api/
  prisma/schema.prisma (+ migração 20261207000000_user_area)
  src/bugs/definitions/profile.ts, index.ts, packs.ts, active.ts, catalog.ts (CHAOS_SEEDS), README.md
  src/users/profiles.ts                            profile_bug_user
  src/profile/profile-state.ts, profile-state.module.ts   perfil com padrões, reset "perfil"
  src/profile/profile.module.ts, profile.service.ts, profile.controller.ts, rules.ts
  src/profile/image-type.ts, avatar-upload.interceptor.ts
  src/profile/history.ts, history.service.ts      histórico (funções puras + leitura)
  src/wishlist/wishlist.module.ts, wishlist.service.ts, wishlist.controller.ts, rules.ts
  src/commerce/checkout.service.ts                 applyPaidEffects tira da lista
  src/catalog/catalog.service.ts, catalog.module.ts       esconder_18, na_lista_desejos
  src/auth/auth.service.ts, auth.module.ts         me com nome_exibicao e tem_avatar
apps/web/
  player/index.html                                segunda entrada do Vite (minijogo)
  vite.config.ts, nginx.conf
  src/player/main.tsx, Minigame.tsx
  src/pages/PlayPage.tsx, ProfilePage.tsx, WishlistPage.tsx, LibraryPage.tsx, GameDetailPage.tsx
  src/commerce/PlayButton.tsx                      só navega
  src/profile/api.ts, initials.ts, Avatar.tsx, ProfileForm.tsx, PreferenceToggles.tsx, AvatarUpload.tsx,
    HistoryTable.tsx, player-card-element.ts, PlayerCard.tsx
  src/components/Switch.tsx
  src/wishlist/api.ts, WishlistList.tsx, WishlistButton.tsx
  src/layout/Header.tsx, auth/AuthProvider.tsx, App.tsx, presentation/ids.ts, pages/locator-policy.ts,
    pages/LoginPage.tsx, i18n/pt-BR.ts
```

---

### Task 1: Documentação da área do usuário (antes do código)

**Arquivos:**
- Criar: `docs/produto/08-area-do-usuario.md`
- Modificar: `docs/produto/01-autenticacao.md`, `04-catalogo.md`, `05-carrinho-e-compra.md`, `06-aluguel.md`, `07-assinatura.md`, `90-guia-de-teste.md`
- Teste: `apps/web/src/pages/DocsPage.test.tsx`

**Interfaces:**
- Produz: as regras, telas, rotas, mensagens e critérios que as tarefas seguintes copiam.

- [ ] **Passo 1: Testes que falham** em `DocsPage.test.tsx`:
  - `"o índice lista Área do usuário"`;
  - `"o guia cobre o profile_bug_user, o histórico e os arquivos do avatar"`: o guia contém `profile_bug_user`, "8 adições", "1 MB" e "62 bugs".
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- DocsPage`. Esperado: FAIL.
- [ ] **Passo 3: Escrever.**
  - `08-area-do-usuario.md` (título "# Área do usuário") cobre:
    - as seções 5.1 a 5.8 do spec: biblioteca com busca e ordenação, tela do jogo e minijogo, perfil (dados, preferências, avatar, histórico), cartão do jogador, lista de desejos, responsividade, estado inicial e rotas com os formatos;
    - a tabela de mensagens das Restrições globais;
    - critérios "Dado / Quando / Então" (ex.: histórico com 11 linhas → página 2 com 1 linha);
    - nada sobre bugs nem localizadores.
  - `04-catalogo.md`: "Esconder jogos 18+" vale para `GET /api/games` (listagem e busca) e `GET /api/home`, não para o detalhe; o detalhe ganha `na_lista_desejos`.
  - `01-autenticacao.md`: `usuario.nome_exibicao` e `usuario.tem_avatar` no `/api/auth/me`.
  - `05-carrinho-e-compra.md`: o pedido pago (cartão ou Pix confirmado) tira da lista de desejos os jogos comprados; aluguel não tira.
  - `06-aluguel.md` e `07-assinatura.md`: "Jogar" leva à tela do jogo, que chama o `play`. Troque o texto antigo "Iniciando <nome>...".
  - `90-guia-de-teste.md`:
    - linha do `profile_bug_user` ("Bugs da área do usuário: perfil, avatar, histórico, lista de desejos e tela do jogo (Etapa 6)");
    - seção "Área do usuário" com como passar de 10 linhas no histórico (usuário de teste: 3 linhas iniciais + 8 adições à lista de desejos) e como preparar arquivos de teste para o avatar (uma imagem pequena, uma acima de 1 MB, uma acima de 10 MB, um texto renomeado para `.png`);
    - aviso de que o sorteio do `chaos_user` passa a ter **62 bugs** e as seeds anotadas sorteiam outro conjunto.
- [ ] **Passo 4: Rodar.** O mesmo comando e `corepack pnpm format:check`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `docs: regras da área do usuário e guia de teste atualizado`

### Task 2: Bugs da área, pacote `profile` e `profile_bug_user`

**Arquivos:**
- Criar: `apps/api/src/bugs/definitions/profile.ts`
- Modificar:
  - API: `bugs/definitions/index.ts`, `bugs/packs.ts`, `bugs/active.ts` (`BugCode`), `bugs/definitions/catalog.ts` (`CHAOS_SEEDS`), `bugs/README.md`, `users/profiles.ts`;
  - web: `apps/web/src/presentation/ids.ts`, `apps/web/src/pages/LoginPage.tsx` (lista de usuários);
  - testes: `apps/api/test/helpers/db.ts` (`EMPTY_PACKS.profile`).
- Teste:
  - novo: `apps/api/test/bugs/profile-definitions.spec.ts`;
  - existentes: `catalog-definitions.spec.ts`, `checkout-definitions.spec.ts`, `rental-definitions.spec.ts`, `subscription-definitions.spec.ts` (contagem) e `apps/api/test/users/profiles.spec.ts`.

**Interfaces:**
- Produz:
  - `PROFILE_BUGS: readonly BugDefinition[]` com os 12 códigos:
    - área `"profile"`, escopo `"sessao"`;
    - tipos e severidades da tabela da seção 7 do spec (funcional (API) → `funcional`, validação → `validacao`, cálculo → `calculo`, `api`, `visual`, `acessibilidade`; alta/média/baixa → `alta`/`media`/`baixa`);
    - o "Sintoma público" do spec, literal, como `symptom`, e "O que acontece" como `description`;
  - `frontend: true` com os `presentationId` das Restrições globais só nos 4;
  - `PackName` ganha `"profile"`; `PACKS.profile` = os 12; `BugCode` ganha os 12;
  - `PROFILES.profile_bug_user` = `profile("profile_bug_user", "fixed", "profile")`;
  - em `ids.ts`: `FRAME_SHIFT`, `HANDLE_PLAIN`, `ROW_NEXT`, `TABLE_WIDE`.
- [ ] **Passo 1: Testes que falham:**
  - `"12 bugs do perfil, todos sessao, com o sintoma do spec"`: os sintomas começam por "Lista de desejos:", "Perfil:", "Histórico:" ou "Jogar:" e são únicos;
  - `"tipos e severidades da tabela do spec"`: um `toEqual` com os 12 pares;
  - `"os 4 de frontend têm os presentationId do plano, distintos de todos os outros"`;
  - `"pacote profile = os 12"`;
  - `"o catálogo sorteável tem 62"`: troque o 50 dos testes existentes;
  - `profiles.spec.ts`: 11 perfis, e `PROFILES["profile_bug_user"]?.pack` = `"profile"`;
  - as seeds de `CHAOS_SEEDS` ainda sorteiam o bug que dizem (o teste existente acusa).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- definitions profiles`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
  - Recalcule `CHAOS_SEEDS` para os 62 sorteáveis, como na Etapa 5.
  - O README ganha:
    - a tabela dos 12, com como reproduzir cada um pelo `profile_bug_user` (ex.: `PRF_HISTORICO_PAGINA_REPETE`: adicionar 8 jogos à lista de desejos e abrir a página 2 do histórico; `PRF_JOGO_TROCADO_NO_IFRAME`: "Jogar" em Noite sem Lua abre o minijogo de Arena de Gelo);
    - a seção de seeds com a menção "Etapa 6, 62 sorteáveis" e as seeds antigas.
  - `LoginPage` lista o `profile_bug_user` depois do `subscription_bug_user`.
- [ ] **Passo 4: Rodar** todo o `test/bugs`, `test/users` e `corepack pnpm --filter web test -- Login`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): catálogo de bugs da área do usuário e pacote do profile_bug_user`

### Task 3: Esquema, perfil, preferências, "Esconder 18+" e `/api/auth/me`

**Arquivos:**
- Modificar:
  - `apps/api/prisma/schema.prisma` (+ migração `20261207000000_user_area` com as 4 tabelas), `apps/api/src/app.module.ts`;
  - catálogo e autenticação: `src/catalog/catalog.service.ts`, `src/catalog/catalog.module.ts`, `src/auth/auth.service.ts`, `src/auth/auth.module.ts`;
  - shared: `packages/shared/src/auth.ts`, `catalog.ts`, `index.ts`;
  - testes: `apps/api/test/sandbox/sandbox.registry.spec.ts` (lista de handlers).
- Criar:
  - `packages/shared/src/profile.ts`;
  - `apps/api/src/profile/profile-state.ts`, `profile-state.module.ts`, `profile.module.ts`, `profile.service.ts`, `profile.controller.ts`, `rules.ts`.
- Teste: `apps/api/test/profile/profile.e2e.spec.ts`, `apps/api/test/profile/profile-bugs.e2e.spec.ts`, `apps/api/test/profile/profile-schemas.spec.ts`, `apps/api/test/schema.spec.ts`

**Interfaces:**
- Consome: Task 2 (`BugCode`).
- Produz:
  - Prisma (todas com `onDelete: Cascade` da sessão):
    - `SessionProfile` (`session_profiles`): `sessionId` PK, `nomeExibicao`, `bio` (padrão `""`), `ofertasEmail`/`avisos`/`esconder18`/`perfilPublico` Boolean com os padrões do spec, `updatedAt`;
    - `SessionAvatar` (`session_avatars`): `sessionId` PK, `mime`, `bytes Bytes`, `updatedAt`;
    - `WishlistItem` (`wishlist_items`): `id` uuid, `sessionId`, `gameId` (FK `Game`), `posicao Int`, `adicionadoEm`, `@@index([sessionId, posicao])`. **Sem** índice único por (sessão, jogo): o `PRF_DESEJO_DUPLICADO` precisa gravar dois;
    - `WishlistAddition` (`wishlist_additions`): `id` autoincrement, `sessionId`, `gameId`, `at`, `@@index([sessionId, at])`;
  - `packages/shared/src/profile.ts`:
    - `PREFERENCE_KEYS = ["ofertas_email", "avisos", "esconder_18", "perfil_publico"] as const`;
    - `AVATAR_MAX_BYTES = 1_048_576`, `UPLOAD_MAX_BYTES = 10_485_760`, `AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"] as const`;
    - `profileSchema` com os campos da seção 5.8 (`usuario`/`email` anuláveis, `membro_desde` ISO, `preferencias`, `contagem: { biblioteca, lista_desejos, pedidos }`);
    - `updateProfileSchema`: `{ nome_exibicao?, bio?, preferencias?: Partial<Record<PreferenceKey, boolean>> }`. O schema confere o tipo, o nome com **no máximo** 40 depois do trim e a bio com até 160 depois do trim. O mínimo de 2 fica no serviço, por causa do `PRF_NOME_UM_CARACTERE`;
  - `meResponseSchema.usuario` ganha `nome_exibicao: string` e `tem_avatar: boolean`; `gameDetailSchema` ganha `na_lista_desejos: boolean` (provisório `false`; a Task 5 liga); `inteiro` exportado;
  - `ProfileState`:
    - `values(session, db?): Promise<ProfileValues>` (linha gravada ou os padrões, sem gravar);
    - `defaultDisplayName(session): Promise<string>` (`username` se `accountId` é null; senão `account.name.trim().slice(0, 40).trim()`);
    - `hasAvatar(session): Promise<boolean>`;
    - `hides18(session | undefined): Promise<boolean>` (false sem login);
    - no `onModuleInit`, registra no `SandboxRegistry` o handler `"perfil"`, que apaga perfil e avatar da sessão;
  - `ProfileService.get(session): Promise<Profile>` e `update(session, body): Promise<Profile>` (upsert). A `contagem` é:
    - `biblioteca`: tamanho do conjunto de comprados ∪ aluguéis com `rentalStatus` `ativo` ∪ jogos do plano quando `planAccess(session).acesso`;
    - `lista_desejos`: linhas de `wishlist_items`;
    - `pedidos`: todos os pedidos, depois de `CommerceState.ensureInitialized`;
  - rotas `GET /api/profile` e `PATCH /api/profile` na tag "Perfil", com exemplos e os status 200, 401 e 422.
- [ ] **Passo 1: Testes que falham** em `profile-schemas.spec.ts`:
  - `updateProfileSchema` aceita `{ nome_exibicao: "  " + "a".repeat(40) + "  " }` e recusa 41 caracteres com a mensagem do nome;
  - recusa bio de 161 caracteres; recusa `preferencias: { avisos: "sim" }` com o campo `preferencias.avisos`;
  - aceita `{}`.
- [ ] **Passo 2: Testes que falham** em `profile.e2e.spec.ts` (`qa_user`):
  - `GET /api/profile`:
    - `usuario` `"qa_user"`, `email` null, `nome_exibicao` `"qa_user"`, `bio` `""`, `tem_avatar` false, `membro_desde` = início da sessão;
    - `preferencias` `{ ofertas_email: false, avisos: true, esconder_18: false, perfil_publico: false }`;
    - `contagem` `{ biblioteca: 3, lista_desejos: 0, pedidos: 3 }`;
    - sem login → 401;
  - `PATCH { nome_exibicao: "  Ana QA  ", bio: "Testo tudo." }` → 200, `nome_exibicao` `"Ana QA"`; o `GET` seguinte confirma;
  - `PATCH { nome_exibicao: "A" }` e `{ nome_exibicao: "   " }` → 422 no campo `nome_exibicao`;
  - `PATCH { preferencias: { ofertas_email: true } }` → 200; o `GET` confirma e as outras preferências não mudam;
  - `esconder_18`:
    - ligado → `GET /api/games?tamanho=48` com total 35 e nenhum item com `classificacao` `"18"`; `GET /api/games?busca=noite` sem `noite-sem-lua`;
    - `GET /api/home` sem jogos "18" e com 6 em `mais_bem_avaliados`;
    - `GET /api/games/noite-sem-lua` → 200;
    - outra sessão do `qa_user` continua com 40;
  - `GET /api/auth/me` → `usuario.nome_exibicao` = o nome salvo, `tem_avatar` false;
  - conta do cadastro com nome de 60 caracteres (crie com `prisma.account.create` e `hashPassword`, como em `account-clock.e2e.spec.ts`) → `nome_exibicao` com os 40 primeiros, `usuario` null, `email` = o e-mail, `contagem.pedidos` 0;
  - reset → perfil volta aos padrões.
- [ ] **Passo 3: Testes que falham** em `profile-bugs.e2e.spec.ts` (`profile_bug_user` ligado; `qa_user` e `BUGS_ENABLED=false` como controle):
  - `PRF_NOME_UM_CARACTERE`: `PATCH { nome_exibicao: "A" }` → 200 com `"A"`; `{ nome_exibicao: "   " }` → 200 com `""`;
  - `PRF_PREFERENCIA_NAO_PERSISTE`: `PATCH { preferencias: { ofertas_email: true, avisos: false } }` → 200 com os dois valores novos; o `GET` traz `ofertas_email` false e `avisos` false.
- [ ] **Passo 4: Rodar.** `corepack pnpm --filter api test -- profile schema`. Esperado: FAIL.
- [ ] **Passo 5: Implementar.**
  - Esquema e migração, gerada com `prisma migrate diff`.
  - `ProfileStateModule` importa só o `SandboxModule`; o `CatalogModule` e o `AuthModule` o importam. O `ProfileModule` importa `SessionsModule`, `ProfileStateModule`, `CommerceStateModule` e `SubscriptionModule`.
  - Filtro de 18+ em `CatalogService.list` (antes da ordenação e do total) e em `home`.
  - Pontos de bug, com o comentário de bug proposital:
    - `PRF_NOME_UM_CARACTERE`: na conferência do mínimo em `update`;
    - `PRF_PREFERENCIA_NAO_PERSISTE`: grava sem `ofertas_email` e responde com o valor pedido.
  - Atualize `sandbox.registry.spec.ts` com o novo handler, na ordem de registro.
- [ ] **Passo 6: Rodar** os testes desta task e `corepack pnpm --filter api test -- catalog auth sandbox`. Esperado: PASS.
- [ ] **Passo 7: Commit.** `feat(api): perfil, preferências, esconder 18+ e nome de exibição no me`

### Task 4: Avatar (upload multipart, tipo pela assinatura, 413)

**Arquivos:**
- Criar: `apps/api/src/profile/image-type.ts`, `apps/api/src/profile/avatar-upload.interceptor.ts`
- Modificar: `apps/api/src/profile/profile.service.ts`, `profile.controller.ts`, `apps/api/package.json` (`@types/multer` dev), `apps/web/nginx.conf` (`client_max_body_size 11m;`)
- Teste: `apps/api/test/profile/image-type.spec.ts`, `apps/api/test/profile/avatar.e2e.spec.ts`, `apps/api/test/profile/avatar-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Task 3 (`ProfileService`, `SessionAvatar`, `AVATAR_MAX_BYTES`, `UPLOAD_MAX_BYTES`).
- Produz:
  - `detectImageType(buf: Buffer): "image/png" | "image/jpeg" | "image/webp" | null`. Assinaturas:
    - PNG: `89 50 4E 47 0D 0A 1A 0A`;
    - JPEG: `FF D8 FF`;
    - WebP: `RIFF` nos bytes 0–3 e `WEBP` nos bytes 8–11.
  - `AvatarUploadInterceptor`: roda `multer({ storage: memoryStorage(), limits: { fileSize: UPLOAD_MAX_BYTES, files: 1 } }).single("arquivo")` e traduz os erros do multer:
    - `LIMIT_FILE_SIZE` → `ProblemException(413, "O arquivo passa do limite de envio (10 MB).")`;
    - `LIMIT_UNEXPECTED_FILE` → 422 "Escolha uma imagem." no campo `arquivo`;
  - `ProfileService.setAvatar(session, file?: Express.Multer.File): Promise<Profile>`: sem arquivo → 422; `size` acima do limite → 422 de tamanho; `detectImageType` null → 422 de tipo; grava o tipo detectado (nunca o informado);
  - `getAvatar(session): Promise<{ mime: string; bytes: Buffer }>` (404 sem avatar) e `deleteAvatar(session): Promise<void>`;
  - rotas:
    - `POST /api/profile/avatar`: `@ApiConsumes("multipart/form-data")` e `@ApiBody` com `arquivo` `format: binary`; status 200, 401, 413 e 422;
    - `GET /api/profile/avatar`: `@ApiProduces` com os 3 tipos, `Cache-Control: no-store`; status 200, 401 e 404;
    - `DELETE /api/profile/avatar`: 204, também sem avatar.
- [ ] **Passo 1: Testes que falham** em `image-type.spec.ts`:
  - os 3 cabeçalhos mínimos são reconhecidos;
  - `Buffer.from("olá")`, um buffer vazio, `RIFF....WAVE` e um GIF (`47 49 46 38`) → null.
- [ ] **Passo 2: Testes que falham** em `avatar.e2e.spec.ts` (`qa_user`; monte os arquivos em memória: um cabeçalho válido completado com zeros até o tamanho desejado):
  - PNG de 1 KB → 200 com `tem_avatar` true; `GET /api/profile/avatar` → 200, `Content-Type: image/png`, `Cache-Control: no-store` e os mesmos bytes; `/api/auth/me` → `tem_avatar` true;
  - **Foco 3:**
    - PNG de exatamente 1.048.576 bytes → 200; de 1.048.577 → 422 "A imagem deve ter no máximo 1 MB.";
    - texto como `foto.png`/`image/png` → 422 "Envie uma imagem PNG, JPEG ou WebP.";
    - JPEG como `foto.txt`/`text/plain` → 200, e o `GET` responde `image/jpeg`;
    - corpo JSON, multipart sem arquivo e arquivo no campo `foto` → 422 "Escolha uma imagem.";
  - arquivo de texto de 2 MB → 422 de **tamanho** (tamanho antes do tipo);
  - 10.485.761 bytes → 413 em `application/problem+json`, com o `detail` do spec;
  - trocar (enviar um WebP depois do PNG) → o `GET` responde `image/webp`;
  - `DELETE` → 204; `GET` → 404 "Você não tem foto de perfil."; `DELETE` de novo → 204;
  - reset apaga o avatar; sem login → 401 nas 3 rotas.
- [ ] **Passo 3: Testes que falham** em `avatar-bugs.e2e.spec.ts`, `PRF_AVATAR_SEM_LIMITE`:
  - `profile_bug_user`: PNG de 3 MB → 200; de 5.242.880 bytes → 200; de 5.242.881 → 422 de tamanho;
  - `qa_user` e `BUGS_ENABLED=false`: 3 MB → 422.
- [ ] **Passo 4: Rodar.** `corepack pnpm --filter api test -- image-type avatar`. Esperado: FAIL.
- [ ] **Passo 5: Implementar.** `corepack pnpm --filter api add -D @types/multer`. O limite do avatar é `AVATAR_MAX_BYTES`, ou `5 * AVATAR_MAX_BYTES` com o bug (comentário de bug proposital no ponto da escolha). nginx a `11m`.
- [ ] **Passo 6: Rodar** os testes desta task. Esperado: PASS.
- [ ] **Passo 7: Commit.** `feat(api): avatar com upload multipart, tipo pela assinatura e teto de 10 MB`

### Task 5: Lista de desejos (API) e a compra que tira da lista

**Arquivos:**
- Criar: `packages/shared/src/wishlist.ts`, `apps/api/src/wishlist/wishlist.module.ts`, `wishlist.service.ts`, `wishlist.controller.ts`, `rules.ts`
- Modificar:
  - `apps/api/src/commerce/checkout.service.ts` (`applyPaidEffects`), `apps/api/src/catalog/catalog.service.ts` (`na_lista_desejos`), `apps/api/src/app.module.ts`;
  - shared: `packages/shared/src/index.ts`.
- Teste: `apps/api/test/wishlist/wishlist.e2e.spec.ts`, `apps/api/test/wishlist/wishlist-purchase.e2e.spec.ts`, `apps/api/test/wishlist/wishlist-bugs.e2e.spec.ts`

**Interfaces:**
- Consome: Task 3 (tabelas `WishlistItem`/`WishlistAddition`, `inteiro`); `CatalogService.vigentes`, `CatalogService.resolveId`, `CommerceState.ensureInitialized`, `JA_NA_BIBLIOTECA`, `JOGO_NAO_ENCONTRADO`.
- Produz:
  - shared:
    - `WISHLIST_MAX = 30`;
    - `wishlistItemSchema`: `{ jogo_id, slug, nome, posicao, preco, preco_original: number | null, em_promocao, adicionado_em }`. `preco` é o vigente; `preco_original` é o cheio só em promoção;
    - `addWishlistSchema`: `{ jogo_id }`; `reorderWishlistSchema`: `{ jogo_ids: number[] }`;
  - `WishlistService`:
    - `list(session): Promise<WishlistItem[]>` (ordem de `posicao`, `posicao` devolvida como 1..N);
    - `add(session, jogoId): Promise<WishlistItem>`: transação com a linha da sessão em `FOR UPDATE`; confere, nesta ordem, jogo inexistente, comprado, já na lista e cheia; grava o item com `posicao` = maior + 1 e uma `WishlistAddition` com `at = now(session)`;
    - `remove(session, jogoId): Promise<void>`: apaga todas as linhas do jogo;
    - `reorder(session, jogoIds): Promise<WishlistItem[]>`: compara como multiconjunto; regrava `posicao`; com jogo repetido, as linhas do mesmo jogo mantêm a ordem relativa;
    - no `onModuleInit`, registra o handler `"lista_desejos"`, que apaga itens e adições;
  - `applyPaidEffects` apaga, na mesma transação, as linhas de `wishlist_items` da sessão com `gameId` em `p.jogoIds` (só os comprados);
  - `GET /api/games/{id}` com `na_lista_desejos` (contagem direta no Prisma; false sem login);
  - rotas `GET/POST /api/wishlist`, `DELETE /api/wishlist/{jogo_id}` e `PUT /api/wishlist/order`, na tag "Lista de desejos", com exemplos e os status 200, 201, 204, 401, 404, 409 e 422. O `WishlistModule` importa `SessionsModule`, `SandboxModule`, `CatalogModule` e `CommerceStateModule`.
- [ ] **Passo 1: Testes que falham** em `wishlist.e2e.spec.ts` (`qa_user`):
  - `GET` → `[]`;
  - adicionar `pista-neon` → 201: `posicao` 1, `preco` 39.9, `preco_original` 59.9, `em_promocao` true;
  - adicionar `estrela-de-ferro` → `posicao` 2, `preco` 100, `preco_original` null;
  - `noite-sem-lua` (alugado) entra;
  - erros:
    - `torres-de-cristal` (comprado) → 409 "Você já tem este jogo.";
    - `pista-neon` de novo → 409 "Este jogo já está na sua lista de desejos.";
    - `jogo_id` 999 → 404 "Jogo não encontrado.";
    - `jogo_id: "x"` → 422;
  - 30 jogos e o 31º → 409 "Sua lista de desejos está cheia (30 jogos).";
  - `PUT /order` com a ordem invertida → 200 na nova ordem; o `GET` confirma;
  - `PUT /order` com um jogo a menos, um a mais ou repetido → 422 com a mensagem do spec;
  - `DELETE` do 1º → 204, e as posições voltam a 1..N; `DELETE` de novo → 404 "Este jogo não está na sua lista de desejos.";
  - detalhe com `na_lista_desejos` true/false;
  - reset → lista vazia;
  - **Foco 1:** dois `POST` simultâneos do mesmo jogo → um 201 e um 409; com 29 itens, dois jogos diferentes ao mesmo tempo → um 201 e um 409 de lista cheia;
  - sem login → 401.
- [ ] **Passo 2: Testes que falham** em `wishlist-purchase.e2e.spec.ts` (**Foco 4**):
  - cartão aprovado com `estrela-de-ferro` na lista → sai da lista;
  - cartão recusado (`4000 0000 0000 0002`) → fica;
  - Pix aguardando → fica; Pix confirmado (`POST /api/orders/{id}/pix/confirm`) → sai;
  - aluguel pago de um jogo da lista → fica;
  - pedido misto (compra de A, aluguel de B, os dois na lista) → só A sai.
- [ ] **Passo 3: Testes que falham** em `wishlist-bugs.e2e.spec.ts` (`profile_bug_user`; `qa_user` e `BUGS_ENABLED=false` como controle):
  - `PRF_ORDEM_NAO_SALVA`, lista [A, B, C]:
    - `PUT [C, A, B]` → 200 com [C, A, B], e o `GET` traz [A, B, C];
    - `PUT [A, C, B]` → o `GET` traz [A, C, B];
  - `PRF_DESEJO_DUPLICADO`: adicionar A de novo → 201 com `posicao` 4; o `GET` tem A duas vezes;
  - `PRF_PROMO_IGNORADA`: `pista-neon` com `preco` 59.9, `preco_original` null e `em_promocao` false.
- [ ] **Passo 4: Rodar.** `corepack pnpm --filter api test -- wishlist`. Esperado: FAIL.
- [ ] **Passo 5: Implementar.** Pontos de bug, com o comentário de bug proposital:
  - `PRF_ORDEM_NAO_SALVA`: em `reorder`, quando `jogoIds[0]` difere do primeiro atual, responde a lista montada em memória e não grava;
  - `PRF_DESEJO_DUPLICADO`: pula a conferência de "já na lista" (o limite continua valendo);
  - `PRF_PROMO_IGNORADA`: em `list`, ao montar o preço.
- [ ] **Passo 6: Rodar** os testes desta task e `corepack pnpm --filter api test -- checkout orders catalog`. Esperado: PASS.
- [ ] **Passo 7: Commit.** `feat(api): lista de desejos, reordenar e compra paga tirando da lista`

### Task 6: Histórico da conta (API)

**Arquivos:**
- Criar: `apps/api/src/profile/history.ts`, `apps/api/src/profile/history.service.ts`
- Modificar: `packages/shared/src/profile.ts`, `apps/api/src/profile/profile.controller.ts`, `profile.module.ts`
- Teste: `apps/api/test/profile/history.spec.ts`, `apps/api/test/profile/history.e2e.spec.ts`, `apps/api/test/profile/history-bugs.e2e.spec.ts`

**Interfaces:**
- Consome:
  - Task 3 (`ProfileService`) e Task 5 (`WishlistAddition`);
  - `toOrder` de `commerce/checkout.service.ts`, para o status como em `/pedidos`, inclusive o `expirado` do Pix;
  - os pedidos e as cobranças vêm do Prisma; as cobranças passam pelo `SubscriptionService.catchUp` antes.
- Produz:
  - shared:
    - `HISTORY_PAGE_SIZE = 10`;
    - `historyQuerySchema`: `{ pagina: inteiro("pagina", 1, null, 1), ordem: "data"|"valor" (padrão "data"), direcao: "desc"|"asc" (padrão "desc") }`, com as mensagens das Restrições globais;
    - `historyItemSchema`: `{ data, tipo: "pedido"|"assinatura"|"lista_desejos", numero, descricao, valor, status }` (anuláveis como no spec);
    - `historyPageSchema`: `{ itens, pagina, por_pagina, total, total_paginas }`, com `total_paginas = ceil(total / 10)`;
  - `history.ts` (puro):
    - `describeOrder(nomes: string[]): string` → `"A, B, C"` ou `"A, B, C e mais 2"`;
    - `describeCharge(tipo, plano): string` → `"Assinatura" | "Renovação" | "Upgrade" | "Pagamento da pendência"` + `" — plano Básico"` ou `" — plano Premium"`;
    - `sortHistory(rows: HistoryRow[], ordem, direcao, valorComoTexto: boolean): HistoryRow[]`. `HistoryRow` = item + `chave` de desempate final: tipo na ordem pedido, assinatura, lista_desejos; depois `numero` decrescente; adições pelo `id` decrescente. Com `valorComoTexto`, compara como texto o valor formatado por `Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })` ("R$ 100,00");
    - `pageSlice<T>(rows: T[], pagina: number, repete: boolean): T[]`;
  - `HistoryService.page(session, query): Promise<HistoryPage>`; rota `GET /api/profile/history` (tag "Perfil", status 200, 401 e 422).

`pageSlice` com `repete` (o algoritmo do `PRF_HISTORICO_PAGINA_REPETE`: a janela recua 1, com o mesmo tamanho da página correta, para que o último item nunca apareça):

```ts
const inicio = (pagina - 1) * 10;
const fim = Math.min(inicio + 10, rows.length);
return repete && pagina >= 2 ? rows.slice(inicio - 1, fim - 1) : rows.slice(inicio, fim);
```

- [ ] **Passo 1: Testes que falham** em `history.spec.ts`:
  - `describeOrder(["A","B","C","D","E"])` = `"A, B, C e mais 2"`; `describeOrder(["A","B"])` = `"A, B"`;
  - `describeCharge("pendencia","basico")` = `"Pagamento da pendência — plano Básico"`;
  - `sortHistory` por valor: as linhas `valor: null` ficam no fim em `asc` e em `desc`; empate de valor → data decrescente;
  - `pageSlice`:
    - 11 linhas: página 2 = [10]; com `repete`, [9];
    - página 3 = [];
    - 20 linhas com `repete`: página 2 = índices 9..18.
- [ ] **Passo 2: Testes que falham** em `history.e2e.spec.ts` (`qa_user`):
  - início → `total` 3, números `GB-0003`, `GB-0002`, `GB-0001`, nessa ordem;
  - `GB-0003`: tipo `pedido`, descrição `"Reino de Quartzo, Noite sem Lua"`, `valor` 31.8, `status` `"pago"`;
  - comprar `estrela-de-ferro` (`GB-0004`, 100) e ordenar por valor:
    - `desc` → `GB-0004`, `GB-0001`, `GB-0002`, `GB-0003`;
    - `asc` → `GB-0003`, `GB-0002`, `GB-0001`, `GB-0004`;
  - adicionar 8 jogos à lista → `total` 11, `total_paginas` 2; a página 2 tem só `GB-0001`; as adições têm `numero`, `valor` e `status` null e descrição `"Adicionou <jogo>"`;
  - remover da lista não apaga a linha;
  - assinatura Básico sem teste → linha `AS-0001`, tipo `assinatura`, `"Assinatura — plano Básico"`, 29.9, `"aprovada"`;
  - `pagina=9` → 200 com `itens: []`; `pagina=0`, `ordem=preco` e `direcao=x` → 422;
  - conta do cadastro → `total` 0;
  - **Foco 2:** com o relógio congelado (`relogio` de `test/subscription/helpers.ts`), 12 adições no mesmo instante. Nas 4 combinações de ordem e direção, a soma das páginas dá cada linha uma vez, na mesma ordem em duas leituras;
  - **Foco 5:** o roteiro de reset das Restrições globais (perfil, `esconder_18`, avatar, lista e histórico).
- [ ] **Passo 3: Testes que falham** em `history-bugs.e2e.spec.ts` (`profile_bug_user`; `qa_user` e `BUGS_ENABLED=false` como controle):
  - `PRF_HISTORICO_VALOR_TEXTO`: com `GB-0004`, valor `desc` → `GB-0001`, `GB-0002`, `GB-0003`, `GB-0004`;
  - `PRF_HISTORICO_PAGINA_REPETE`: com 8 adições, a página 2 traz `GB-0002` (repetido do fim da página 1), e `GB-0001` não aparece em página nenhuma.
- [ ] **Passo 4: Rodar.** `corepack pnpm --filter api test -- history`. Esperado: FAIL.
- [ ] **Passo 5: Implementar.** Os dois bugs entram em `HistoryService.page`, passando `valorComoTexto` e `repete` por `isActive`, com o comentário de bug proposital em cada ponto.
- [ ] **Passo 6: Rodar** toda a suíte da API (`corepack pnpm --filter api test`). Esperado: PASS (os bugs das Etapas 2 a 5 continuam iguais).
- [ ] **Passo 7: Commit.** `feat(api): histórico da conta com ordenação e paginação`

### Task 7: Tela do jogo, minijogo no iframe e "Jogar" que só navega

**Arquivos:**
- Criar: `apps/web/player/index.html`, `apps/web/src/player/main.tsx`, `apps/web/src/player/Minigame.tsx`, `apps/web/src/pages/PlayPage.tsx`
- Modificar:
  - `apps/web/vite.config.ts`, `apps/web/src/commerce/PlayButton.tsx`, `apps/web/src/App.tsx` (rota `jogar/:slug` com `RequireAuth`);
  - páginas e textos: `apps/web/src/pages/LibraryPage.tsx`, `GameDetailPage.tsx`, `apps/web/src/i18n/pt-BR.ts`, `apps/web/src/pages/locator-policy.ts`.
- Teste:
  - novos: `apps/web/src/pages/PlayPage.test.tsx`, `apps/web/src/player/Minigame.test.tsx`;
  - existentes: `LibraryPage.test.tsx`, `GameDetailPage.test.tsx`, `locator-policy.test.tsx`.

**Interfaces:**
- Consome: `fetchGame`, `play`, `fetchLibrary` (`commerce/api.ts`, `catalog/api.ts`); `FRAME_SHIFT` (Task 2); `GameCover`.
- Produz:
  - `PlayButton({ slug, desativado?, className? })`: um botão "Jogar" que navega para `/jogar/<slug>` (desativado nos mesmos casos de hoje). Some o texto "Iniciando <nome>...";
  - `PlayPage`:
    - pede `fetchGame(slug)`; 404 → `NotFoundPage`;
    - chama `play(id)` **uma vez** por abertura (sem repetir no StrictMode);
    - com 200: `h1` com o nome, "Jogando agora", "Tempo de jogo: mm:ss" (desde a abertura), `<iframe title="Jogo: <nome>">` com proporção 16:9 e largura total, "Pontuação: N" e o botão "Sair do jogo" (→ `/biblioteca`);
    - com 403/404 do `play`: `role="alert"` com o `detail` e o link "Voltar à biblioteca", sem iframe;
    - aceita só `message` com `event.origin === window.location.origin`, `event.source` = o `contentWindow` do iframe e `data` `{ tipo: "pontuacao", pontos: number }`;
    - busca sempre `fetchLibrary()`, com ou sem a variante, para a rede não denunciar nada;
  - `Minigame`, que lê `?jogo=<slug>` e pede `GET /api/games/<slug>`:
    - mostra a capa, o nome, "Pontos: N", "Clique para pontuar" e "Pausar"/"Continuar";
    - cada clique soma 1 e manda `window.parent.postMessage({ tipo: "pontuacao", pontos }, window.location.origin)`;
    - pausado não pontua; aos 10 pontos, "Você venceu!" e o botão de pontuar desativa;
    - jogo inexistente → "Jogo não encontrado.";
  - Vite: `build.rollupOptions.input = { main: index.html, player: player/index.html }`;
  - `LOCATOR_POLICY` ganha `"/jogar/:slug": "sem_nada"` e `"/player/index.html": "sem_nada"`.

`PRF_JOGO_TROCADO_NO_IFRAME` (algoritmo, só com `useVariant(FRAME_SHIFT)`):
- monte a união de `comprados`, `alugados` e `do_plano.jogos` (sem repetir `jogo_id`), em ordem de nome `localeCompare("pt-BR", { sensitivity: "base" })`;
- o slug do iframe é o do item anterior ao aberto, e o primeiro dá a volta para o último;
- com menos de 2 jogos ou o jogo fora da união, usa o próprio slug;
- o título da tela continua certo.

- [ ] **Passo 1: Testes que falham:**
  - `PlayPage`:
    - `noite-sem-lua` com `play` 200 → título "Noite sem Lua", "Jogando agora", iframe `Jogo: Noite sem Lua` com `src` `/player/index.html?jogo=noite-sem-lua`;
    - o `play` é chamado uma vez;
    - mensagem da mesma origem e do iframe com `pontos: 3` → "Pontuação: 3"; mensagem com origem `https://outro.exemplo` → continua 0;
    - com timers falsos, 65 s depois → "Tempo de jogo: 01:05";
    - `play` 403 "Seu aluguel expirou." → alerta, link "Voltar à biblioteca" e nenhum iframe;
    - `GET /games/x` 404 → página de não encontrado;
    - "Sair do jogo" vai para `/biblioteca`;
    - nenhum `data-testid`;
  - `FRAME_SHIFT` ligada, biblioteca inicial do `qa_user` (Arena de Gelo, Noite sem Lua, Reino de Quartzo, Torres de Cristal):
    - `noite-sem-lua` → iframe com `?jogo=arena-de-gelo` e o título ainda "Noite sem Lua";
    - `arena-de-gelo` → `?jogo=torres-de-cristal`;
    - biblioteca com 1 jogo → o próprio;
  - `Minigame`: 3 cliques → "Pontos: 3" e 3 `postMessage` com `{ tipo: "pontuacao", pontos: 3 }` no último; "Pausar" → clicar não soma, e o botão vira "Continuar"; 10 cliques → "Você venceu!";
  - biblioteca e detalhe: "Jogar" navega para `/jogar/<slug>` e não chama `POST /library/{id}/play`; ajuste os testes que esperavam "Iniciando...".
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- PlayPage Minigame Library GameDetail locator`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** os testes do web, `corepack pnpm --filter web build` e conferir `apps/web/dist/player/index.html`. Esperado: PASS e o arquivo existe.
- [ ] **Passo 5: Commit.** `feat(web): tela do jogo com minijogo em iframe`

### Task 8: Biblioteca com busca e ordenação na URL

**Arquivos:** Modificar `apps/web/src/pages/LibraryPage.tsx`, `apps/web/src/i18n/pt-BR.ts`; teste `apps/web/src/pages/LibraryPage.test.tsx`.

**Interfaces:**
- Consome: `fetchLibrary` e `fetchRentals` (sem mudança na API).
- Produz:
  - parâmetros `?aba=comprados|alugados|plano&busca=<termo>&ordem=nome|nome_desc|recentes`. Os padrões são `comprados` e `nome`, e saem da URL;
  - `normalizeSearch(texto: string): string` (minúsculas, sem acentos via `NFD`), exportada de `LibraryPage.tsx`, ou de um arquivo vizinho se o lint pedir;
  - "Adicionados recentemente": comprados por `comprado_em` decrescente; alugados por `comeca_em` decrescente; do plano por nome A–Z.
- [ ] **Passo 1: Testes que falham:**
  - campo de busca com rótulo "Buscar na biblioteca" acima das abas; combobox "Ordenar por" com "Nome (A–Z)" (padrão), "Nome (Z–A)" e "Adicionados recentemente";
  - "arena" e "ARENA" acham "Arena de Gelo"; "cronicas" acha "Crônicas de Âmbar" (mock);
  - sem resultado → `Nenhum jogo encontrado para "xyz".`;
  - "Nome (Z–A)" inverte; "Adicionados recentemente" em Comprados põe a compra mais nova primeiro, e em Alugados o aluguel que começou por último;
  - abrir `/biblioteca?aba=alugados&busca=noite&ordem=nome_desc` já mostra a aba, o termo e a ordem; mudar a aba mantém a busca e escreve `aba=` na URL;
  - nenhum `data-testid` (continua `sem_nada`).
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Library`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** No celular, a busca e a ordenação ficam uma embaixo da outra (`flex-col sm:flex-row`), e as abas rolam na horizontal (`overflow-x-auto`).
- [ ] **Passo 4: Rodar** os testes do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): busca e ordenação da biblioteca`

### Task 9: Página de perfil, cartão do jogador (Shadow DOM) e cabeçalho

**Arquivos:**
- Criar:
  - API e utilitários: `apps/web/src/profile/api.ts`, `initials.ts`, `Avatar.tsx`;
  - blocos do perfil: `ProfileForm.tsx`, `PreferenceToggles.tsx`, `AvatarUpload.tsx`, `player-card-element.ts`, `PlayerCard.tsx`;
  - `apps/web/src/components/Switch.tsx`, `apps/web/src/pages/ProfilePage.tsx`.
- Modificar: `apps/web/src/App.tsx` (rota `perfil` com `RequireAuth`), `apps/web/src/layout/Header.tsx`, `apps/web/src/auth/AuthProvider.tsx`, `apps/web/src/i18n/pt-BR.ts`, `apps/web/src/pages/locator-policy.ts`, os mocks de `me` nos testes
- Teste: `apps/web/src/pages/ProfilePage.test.tsx`, `apps/web/src/profile/player-card-element.test.ts`, `apps/web/src/profile/AvatarUpload.test.tsx`, `apps/web/src/layout/Header.test.tsx`, `locator-policy.test.tsx`

**Interfaces:**
- Consome: rotas e schemas das Tasks 3 e 4.
- Produz:
  - `profile/api.ts`:
    - `PROFILE_KEY`, `HISTORY_KEY`;
    - `fetchProfile`, `updateProfile(body)`, `uploadAvatar(file: File)` (`FormData` com `arquivo`, via `apiFetch` sem `Content-Type`), `removeAvatar`, `fetchHistory({ pagina, ordem, direcao })`;
    - `avatarUrl(versao: number)` = `/api/profile/avatar?v=<versao>`;
    - toda mutação invalida `PROFILE_KEY` e chama `recarregar()` do `AuthProvider`;
  - `AuthValue` ganha `recarregar?: () => Promise<void>` (o `carregar` atual);
  - `initials(nome: string): string`: primeira letra da primeira e da última palavra, em maiúsculas; uma palavra só → uma letra; vazio → `"?"`;
  - `Avatar({ nome, temAvatar, versao, tamanho })`: foto (`alt` "Foto de perfil") ou as iniciais;
  - `Switch({ rotulo, ligado, onAlternar, desativado? })`: `<button role="switch" aria-checked>` com rótulo visível ligado por `aria-labelledby`;
  - `player-card-element.ts`:
    - `PLAYER_CARD_TAG = "gb-cartao-jogador"`; `definePlayerCard(): void` (idempotente) e a classe `PlayerCardElement extends HTMLElement`;
    - `attachShadow({ mode: "open" })` e `<style>` próprio dentro da sombra;
    - `observedAttributes`: `nome`, `iniciais`, `avatar` (URL ou vazio), `membro-desde` (já em DD/MM/AAAA), `biblioteca`, `lista-desejos`, `pedidos`, `perfil-publico` (`"true"`/`"false"`), `estado` (`""`, `"salvo"`, `"erro"`);
    - renderiza a foto ou as iniciais, o nome, "Membro desde DD/MM/AAAA", os três números com os rótulos "Jogos na biblioteca", "Lista de desejos" e "Pedidos", o switch "Perfil público" e um `role="status"` com "Salvo" ou "Não foi possível salvar.";
    - o clique no switch **não** muda o próprio estado: dispara `CustomEvent("gb-alterar", { detail: { perfil_publico: boolean }, bubbles: true, composed: true })`;
    - a declaração de JSX do elemento fica em `PlayerCard.tsx`;
  - `PlayerCard({ perfil })`: o wrapper React, que passa os atributos e escuta `gb-alterar` por `ref`. Faz o `PATCH { preferencias: { perfil_publico } }` otimista, com `estado` `salvo` ou, no erro, o valor anterior e `erro`.
- [ ] **Passo 1: Testes que falham:**
  - `player-card-element.test.ts`:
    - `shadowRoot` existe e `mode === "open"`;
    - os textos aparecem dentro da sombra e não no light DOM;
    - o clique no switch dispara `gb-alterar` com `{ perfil_publico: true }`;
    - mudar `perfil-publico` atualiza `aria-checked`; `estado="salvo"` mostra "Salvo";
    - nenhum `data-testid` na sombra;
  - `ProfilePage`:
    - mostra "Usuário" `qa_user` (só leitura) ou "E-mail" para conta;
    - nome e bio com contador "11/160";
    - "Salvar" envia `PATCH` e mostra "Perfil atualizado.";
    - 422 → a mensagem embaixo do campo `nome_exibicao`;
  - toggles: "Receber ofertas por e-mail" (desligado), "Avisos de aluguel e assinatura" (ligado) e "Esconder jogos 18+" (desligado); clicar envia `PATCH { preferencias: { <chave>: <novo> } }` na hora, sem botão; com 500, volta ao estado anterior e mostra o erro;
  - `AvatarUpload`:
    - o input tem rótulo "Enviar foto" e `accept="image/png,image/jpeg,image/webp"`;
    - escolher um arquivo mostra a prévia e "Enviando..." e envia `FormData` com `arquivo`;
    - 422/413 → a mensagem em alerta;
    - "Remover foto" envia `DELETE`, e as iniciais voltam;
    - não valida o arquivo no navegador (o servidor responde);
  - `Header`: `header-usuario` com `nome_exibicao`; foto ou iniciais ao lado; links "Perfil" (`header-perfil`, `/perfil`) e "Lista de desejos" (`header-lista-desejos`, `/lista-de-desejos`), também no menu do celular;
  - `LOCATOR_POLICY` ganha `"/perfil": "sem_nada"`, e `/perfil` não tem `data-testid`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Profile player-card AvatarUpload Header locator`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** `nome_exibicao` e `tem_avatar` são obrigatórios no schema do `me`: atualize os mocks de `me` em todos os testes do web.
- [ ] **Passo 4: Rodar** os testes do web e `corepack pnpm --filter web lint`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): perfil, preferências, avatar, cartão do jogador e cabeçalho`

### Task 10: Histórico em tabela, cartões no celular

**Arquivos:** Criar `apps/web/src/profile/HistoryTable.tsx`; modificar `apps/web/src/pages/ProfilePage.tsx`, `apps/web/src/i18n/pt-BR.ts`; teste `apps/web/src/profile/HistoryTable.test.tsx`.

**Interfaces:**
- Consome: `fetchHistory`, `HISTORY_KEY` (Task 9); `historyPageSchema` (Task 6); `TABLE_WIDE` (Task 2); `useMediaQuery`.
- Produz:
  - `HistoryTable()`: tabela com legenda "Histórico da conta" e as colunas Data, Tipo, Número, Descrição, Valor e Status.
    - Data e Valor são botões no `<th>`, com `aria-sort` `descending`/`ascending` (e `none` na outra coluna). Mudar de coluna começa em `desc`; repetir alterna. Toda troca volta à página 1.
    - Os rótulos são "Pedido", "Assinatura" e "Lista de desejos"; os status, os de `/pedidos` mais "Aprovada" e "Recusada"; o vazio de número, valor e status é "—"; a data, DD/MM/AAAA de Brasília.
  - Paginação: "Anterior" e "Próxima" (desativados nas pontas) e "Página N de M". Sem linhas: "Nada por aqui ainda.", sem paginação.
  - `HISTORY_MOBILE_QUERY = "(max-width: 639px)"`: abaixo disso, cada linha vira um cartão (`<ul>`/`<li>` com os mesmos dados rotulados). A ordenação passa a um combobox "Ordenar por" com "Data (mais recente)", "Data (mais antiga)", "Valor (maior)" e "Valor (menor)". A paginação é a mesma.
- [ ] **Passo 1: Testes que falham:**
  - a página 1 pede `GET /profile/history?pagina=1&ordem=data&direcao=desc`; mostra as linhas com "GB-0003", "R$ 31,80" e "Pago", e "Página 1 de 2";
  - "Próxima" pede `pagina=2`;
  - clicar "Valor" pede `ordem=valor&direcao=desc` com `aria-sort="descending"`; de novo, `asc`;
  - vazio → "Nada por aqui ainda.";
  - linha de lista de desejos → "—" em Número, Valor e Status;
  - `matchMedia` de 390 px:
    - sem `table`, com cartões e o combobox; "Valor (menor)" pede `ordem=valor&direcao=asc`;
    - com `TABLE_WIDE` ligada, continua `table` e sem combobox.
  - nenhum `data-testid`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- HistoryTable`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Com `TABLE_WIDE` no celular, a tabela fica com largura mínima fixa (`min-w-[720px]`) e sem contêiner de rolagem, para a página ganhar rolagem horizontal. Sem a variante, a tabela do desktop fica num contêiner `overflow-x-auto`.
- [ ] **Passo 4: Rodar** os testes do web. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): histórico da conta com ordenação, paginação e cartões no celular`

### Task 11: Lista de desejos (tela) e botão no detalhe do jogo

**Arquivos:**
- Criar: `apps/web/src/wishlist/api.ts`, `WishlistList.tsx`, `WishlistButton.tsx`, `apps/web/src/pages/WishlistPage.tsx`
- Modificar:
  - `apps/web/package.json` (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`), `apps/web/src/App.tsx` (rota `lista-de-desejos` com `RequireAuth`);
  - páginas: `apps/web/src/pages/GameDetailPage.tsx`, `CheckoutPage.tsx` e `OrderPage.tsx` (invalidam `WISHLIST_KEY` depois de pagar);
  - `apps/web/src/i18n/pt-BR.ts`, `apps/web/src/pages/locator-policy.ts`.
- Teste: `apps/web/src/pages/WishlistPage.test.tsx`, `apps/web/src/wishlist/WishlistButton.test.tsx`, `GameDetailPage.test.tsx`, `locator-policy.test.tsx`

**Interfaces:**
- Consome: rotas e schemas da Task 5; `addToCart`, `CART_KEY`; `HANDLE_PLAIN` e `ROW_NEXT` (Task 2).
- Produz:
  - `wishlist/api.ts`: `WISHLIST_KEY`, `fetchWishlist`, `addToWishlist(jogoId)`, `removeFromWishlist(jogoId)`, `reorderWishlist(jogoIds)`;
  - `WishlistList({ itens })`, com `DndContext`:
    - sensores: `PointerSensor` (`distance: 5`), `TouchSensor` (`delay: 150, tolerance: 5`) e `KeyboardSensor` (`sortableKeyboardCoordinates`); `SortableContext` com `verticalListSortingStrategy`;
    - a alça (`setActivatorNodeRef`) é um `<button aria-label="Arrastar <nome>">`;
    - `accessibility.screenReaderInstructions` e `announcements` em pt-BR: "Pegou <nome>. Posição N de M.", "<nome> foi para a posição N de M.", "<nome> solto na posição N de M." e "Movimento cancelado. <nome> voltou à posição N.";
    - ao soltar: `arrayMove`, `setQueryData` otimista e `PUT`; no erro, volta à ordem anterior e mostra a mensagem;
  - `data-testid`:
    - `lista-desejos` (o `<ol>`), `lista-desejos-vazia`;
    - por item: `desejo-<slug>`, `desejo-<slug>-posicao`, `desejo-<slug>-preco`, `desejo-<slug>-promocao`, `desejo-<slug>-alca`, `desejo-<slug>-carrinho` e `desejo-<slug>-remover`;
  - cada item mostra a posição, a capa (`GameCover`), o nome, o preço (com o original riscado em `<s>`), o selo "Em promoção", "Adicionado em DD/MM/AAAA", "Adicionar ao carrinho" e "Remover";
  - "Adicionar ao carrinho" usa `addToCart`; com o jogo no carrinho, mostra "No carrinho" desativado; um 409 aparece em alerta;
  - vazia: "Sua lista de desejos está vazia." e o link "Ver jogos" (`/jogos`);
  - `WishlistButton({ jogo })` no detalhe:
    - sem login, leva a `/login?volta=/jogos/<slug>`;
    - com login, "Adicionar à lista de desejos" ou "Na sua lista de desejos" (`aria-pressed="true"`; clicar remove);
    - um 409 aparece em alerta;
    - sem `data-testid` (o detalhe é `sem_nada`);
  - `LOCATOR_POLICY` ganha `"/lista-de-desejos": "com_testid"`.
- [ ] **Passo 1: Testes que falham** (se o jsdom não der posições ao `KeyboardSensor`, simule `getBoundingClientRect` por item, topo = índice × 100):
  - itens na ordem da API, com posição, "R$ 39,90" e o preço original "R$ 59,90" riscado, e o selo "Em promoção";
  - teclado: foco na alça "Arrastar Pista Neon" (`tabindex="0"`), Espaço, Seta para baixo e Espaço → `PUT /wishlist/order` com a nova ordem, e a tela já na ordem nova; com `PUT` 500 → volta à ordem anterior e alerta; Esc no meio → nenhum `PUT`;
  - com `HANDLE_PLAIN` ligada, a alça tem `tabindex="-1"` e o teclado não move nem envia `PUT`;
  - "Remover" no 1º → `DELETE /wishlist/<id do 1º>`; com `ROW_NEXT` ligada → `DELETE` do 2º, e no último → `DELETE` do 1º;
  - "Adicionar ao carrinho" → `POST /cart/items { jogo_id }`;
  - vazia → a mensagem e o link;
  - `WishlistButton`: os três estados e o `POST`/`DELETE`;
  - depois do checkout pago, `WISHLIST_KEY` é invalidada.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test -- Wishlist GameDetail locator`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** `corepack pnpm --filter web add @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`.
  - `HANDLE_PLAIN`: sem o `KeyboardSensor` e com `tabIndex={-1}` na alça.
  - `ROW_NEXT`: o "Remover" do item `i` usa o `jogo_id` de `itens[(i + 1) % itens.length]`.
  - No celular, um item por linha, com a alça à esquerda e `touch-action: none` nela.
- [ ] **Passo 4: Rodar** os testes do web e `corepack pnpm --filter web lint`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): lista de desejos com arrastar por mouse, toque e teclado`

### Task 12: Fechamento

**Arquivos:**
- `apps/api/openapi.json`;
- testes: `apps/api/test/openapi-meta.e2e.spec.ts` (rotas novas), `apps/api/test/no-leak.e2e.spec.ts` (rotas novas, com o `profile_bug_user`);
- `scripts/smoke.sh`, `README.md` (linha "Área do usuário" com link para `docs/produto/08-area-do-usuario.md`).

- [ ] **Passo 1: Testes que falham.**
  - `openapi-meta`:
    - as rotas novas e alteradas (`/api/profile`, `/api/profile/avatar`, `/api/profile/history`, `/api/wishlist`, `/api/wishlist/{jogo_id}`, `/api/wishlist/order`, `GET /api/games`, `GET /api/games/{id}`, `GET /api/home` e `GET /api/auth/me`) estão documentadas, nas tags "Perfil" e "Lista de desejos" quando novas, com descrição, exemplos e os status 200, 201, 204, 401, 404, 409, 413 e 422 onde se aplicam;
    - o `POST /api/profile/avatar` tem `multipart/form-data` no `requestBody`;
    - provar que falha com uma rota falsa.
  - `no-leak`: com o `profile_bug_user` (12 bugs ligados), percorrer perfil, preferências, avatar (inclusive o 413), histórico, lista de desejos (adicionar, reordenar, remover), detalhe, catálogo, home e `me`. Nenhuma resposta contém um código `PRF_` ou um sintoma.
- [ ] **Passo 2: Implementar** o export (`corepack pnpm --filter api openapi:export`), o README e o smoke. O smoke ganha:
  - `GET /api/profile` do `qa_user` com `"nome_exibicao":"qa_user"`;
  - `GET /player/index.html` → 200;
  - um arquivo de 6 MB de zeros enviado a `POST /api/profile/avatar` pelo nginx → **422**, e não 413 (prova o `client_max_body_size 11m`).
- [ ] **Passo 3: Verificação completa:**
  - `corepack pnpm test`, `lint`, `typecheck`, `format:check`, `corepack pnpm --filter api openapi:check` e `build` + `check:bundle` (com os 12 códigos e sintomas novos, inclusive o `dist/player`): tudo verde;
  - `docker compose up --build -d` e `./scripts/smoke.sh`: "smoke OK";
  - no navegador, no desktop e em 390×844, sem erros de JavaScript:
    - `qa_user`:
      - biblioteca: busca, ordenação e a URL aberta direto;
      - "Jogar": o minijogo abre e a pontuação chega à tela; "Sair do jogo";
      - perfil: editar nome e bio; os três toggles (o 18+ some do catálogo e da home);
      - avatar: enviar, trocar e remover, inclusive um arquivo inválido, um acima de 1 MB e um acima de 10 MB; a foto no cabeçalho;
      - histórico com ordenação e duas páginas; no celular, em cartões;
      - cartão do jogador e o toggle "Perfil público" dentro da sombra;
      - lista de desejos: adicionar pelo detalhe, reordenar com mouse e com teclado, recarregar, remover, comprar e ver sair da lista;
      - reset;
    - `profile_bug_user`: os 12 bugs, um por um, pelo gabarito;
    - `subscription_bug_user`, `rental_bug_user` e `checkout_bug_user`: os bugs das Etapas 3 a 5 continuam iguais.
- [ ] **Passo 4: Commit.** `chore: openapi, smoke e README da área do usuário`
