# GameBug — Etapa 8 (Admin e caos completo): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar o painel admin em `/admin`:
- login próprio (`admin` + `ADMIN_PASSWORD`, cookie `gb_admin`);
- sessões (lista e detalhe), com as **áreas exercitadas** gravadas por sessão;
- catálogo de bugs e prévia do sorteio do `chaos_user`;
- pacotes e usuários de teste próprios;
- telas (localizadores) e esquema do banco;
- Swagger separado (`/api/admin/docs`) e `openapi-admin.json` versionado.

**Arquitetura:**
- API: um `AdminModule` em `apps/api/src/admin/`, com um controller por tela e a guarda `AdminGuard` (só o cookie `gb_admin`).
  - O token do admin é um JWT HS256 com chave **derivada** da `SECRET_KEY` (não vale como token do produto, e vice-versa), mais uma lista de revogados em memória.
  - O admin fica fora de tudo do produto: incidentes (middleware e nginx), áreas, `touch`, guardas de sessão.
- Áreas exercitadas: `apps/api/src/areas/` com o mapa rota → área num lugar só e um `AreaMiddleware` que roda **antes** do `IncidentMiddleware`. A identificação da sessão pelo token sai do `IncidentMiddleware` para um serviço comum (`SessionIdentifier`).
- Banco: `session_events` ganha `real_at` e `chave` (evento único por sessão); tabelas novas `custom_packs` e `custom_users`.
- O login resolve usuários próprios depois dos fixos, sem mudar o comportamento dos fixos.
- O OpenAPI público passa a ser montado só com os módulos do produto (`include`), e o do admin só com o `AdminModule`.
- Web: o admin é um pedaço carregado sob demanda (`React.lazy`) montado em `/admin/*`, **fora** do `AuthProvider` e do `NotificationsProvider` do site, com cliente HTTP próprio (sem renovação de token).

**Stack:** a mesma. Nenhuma dependência nova (o limite de tentativas é em memória; `@nestjs/throttler` não está instalado e não entra).

**Spec:** `docs/superpowers/specs/2026-12-13-etapa-8-admin-design.md`. É a autoridade: leia inteiro. **A seção 10 substitui os detalhes anteriores** (em especial a 5.4). Design geral: seções 7, 9 e 10 de `docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md`.

## Restrições globais

**Regras das etapas anteriores** (`CLAUDE.md` e planos das Etapas 0 a 7), que continuam valendo:
- Problem Details com `detail` em pt-BR, validação → 422;
- `openapi.json` em dia; `check:bundle` limpo;
- migração gerada offline com `prisma migrate diff` (abaixo);
- commits pequenos em pt-BR (Conventional Commits), **sem atribuição do Claude** (nada de `Co-Authored-By`).

**Processo:**
- **Nunca rodar dois processos de teste da API ao mesmo tempo no `db-test`.**
- **Migração offline** (o Prisma bloqueia `migrate dev` chamado por agente):

  ```
  git show HEAD:apps/api/prisma/schema.prisma > <scratch>/old.prisma
  corepack pnpm --filter api exec prisma migrate diff --from-schema-datamodel <scratch>/old.prisma --to-schema-datamodel prisma/schema.prisma --script
  ```

  Grave em `prisma/migrations/<timestamp>_<nome>/migration.sql` e rode `corepack pnpm --filter api exec prisma generate`. O `db-test` aplica com `migrate deploy` no `globalSetup`.

**Anti-objetivos (seção 2 do spec), que valem para toda task:**
- **O admin não tem bugs.** Nenhum `isActive` em `src/admin/`. É a referência.
- **Nada do gabarito sai fora do admin:** nem nas rotas públicas, nem no `openapi.json` público, nem no bundle. O web do admin só mostra o que vem da API; o código do web nunca importa o catálogo, os pacotes nem o `LOCATOR_POLICY` em tempo de execução (só os testes importam o `LOCATOR_POLICY`).
- Token de usuário de teste nunca abre o admin; o cookie do admin nunca autentica no produto.

**Relógios:**
- Tudo do admin em **hora real**. Onde aparecer o relógio da sessão, rotular "relógio da sessão".
- Filtros `de`/`ate` no horário de Brasília (`-03:00`, `America/Sao_Paulo`).
- Telas: datas em "DD/MM/AAAA HH:MM:SS", `America/Sao_Paulo`.

**Valores do spec, copiados:**
- **Login:** `POST /api/admin/login` `{ "usuario": "admin", "senha" }`, senha comparada em tempo constante.
  - Cookie `gb_admin`: `HttpOnly`, `SameSite=Strict`, `Path=/api/admin`, `Secure` quando a origem for https (`X-Forwarded-Proto: https`), `Max-Age=28800` (**8 h**, sem renovação).
  - **Limite:** **5** tentativas erradas por IP (`req.ip`) em **60 s** → 429 com `Retry-After`. Bloqueado, até a senha certa recebe 429 até a janela passar.
- **Nomes próprios** (pacote e usuário): `^[a-z][a-z0-9_]{2,29}$`.
- **Pacote:** `bugs` com 1 a 74 códigos (o total de sorteáveis), sem repetição, todos existentes e de escopo `sessao`.
- **Sessões:** **20** por página, mais novas primeiro (`started_at desc`, depois `id`).
- **Áreas:** `autenticacao`, `catalogo`, `checkout`, `incidentes`, `notificacoes`, `profile`, `rental`, `subscription` (as do catálogo; um teste confere).
- **Chaos:** `CHAOS_BUG_COUNT` (padrão 5) sobre os 74 sorteáveis; isso não muda.
- **Motivo novo de revogação:** `usuario_removido`.

**Mensagens fixas:**

| Situação | Status | `detail` |
| --- | --- | --- |
| Login do admin errado | 401 | "Usuário ou senha inválidos." |
| Tentativas demais | 429 | "Muitas tentativas. Tente de novo em 1 minuto." |
| Rota do admin sem o cookie (ou com token do produto) | 401 | "Faça login como admin." |
| Sessão inexistente (ou id que não é UUID) | 404 | "Sessão não encontrada." |
| Pacote com nome repetido | 409 | "Já existe um pacote com esse nome." |
| Pacote fixo alterado ou excluído | 403 | "Pacotes fixos não podem ser alterados." |
| Pacote em uso | 409 | "Pacote em uso por <usuario>." (o primeiro em ordem alfabética) |
| Pacote inexistente (PUT/DELETE) | 404 | "Pacote não encontrado." |
| Bug inválido no pacote | 422 | "Bug inexistente ou fora do escopo de sessão: <CODIGO>." |
| Bug repetido no pacote | 422 | "Bug repetido: <CODIGO>." |
| Usuário com nome repetido (fixo, `admin` ou próprio) | 409 | "Já existe um usuário com esse nome." |
| Pacote do usuário inexistente | 422 | "Pacote não encontrado: <nome>." (campo `pacote`) |
| Usuário fixo removido | 403 | "Usuários fixos não podem ser removidos." |
| Usuário próprio inexistente | 404 | "Usuário não encontrado." |
| `de` depois de `ate` | 422 | "A data inicial não pode ser depois da final." |

**Texto de "reproduzir"** (função pura, Task 4):

| Sessão | Texto |
| --- | --- |
| `chaos_user` | "Entre como `chaos_user` com a seed `<seed>`." |
| `unstable_user` | "Entre como `unstable_user` com a seed `<seed>`. A seed sorteia só os incidentes de surpresa; este usuário não tem bugs." |
| `qa_user` | "Entre como `qa_user`. Ele não tem bugs: é a referência." |
| fixo com pacote | "Esta sessão não tem seed; os bugs vêm do pacote fixo do usuário." |
| próprio | "Entre como `<usuario>`. Esta sessão não tem seed; os bugs vêm do pacote do usuário (uma mudança no pacote vale no próximo login)." |
| conta com bugs na conta | "Entre com a conta `<email>`. Contas do domínio `@auth-bug.test` recebem os bugs de autenticação; não há seed." |
| conta sem bugs | "Entre com a conta `<email>`. Contas fora do domínio `@auth-bug.test` não têm bugs; não há seed." |

**Localizadores do admin:** todas as telas com `data-testid`, sempre com o prefixo `admin-`:
- **login:** `admin-login-usuario`, `admin-login-senha`, `admin-login-entrar`, `admin-login-erro`;
- **layout:** `admin-menu-botao`, `admin-nav`, `admin-nav-sessoes`, `admin-nav-bugs`, `admin-nav-pacotes`, `admin-nav-usuarios`, `admin-nav-telas`, `admin-nav-banco`, `admin-sair`;
- **sessões:** `admin-sessoes-filtro-usuario`, `admin-sessoes-filtro-seed`, `admin-sessoes-filtro-de`, `admin-sessoes-filtro-ate`, `admin-sessoes-filtrar`, `admin-sessoes-limpar`, `admin-sessoes-tabela`, `admin-sessao-linha`, `admin-sessoes-pagina`, `admin-sessoes-anterior`, `admin-sessoes-proxima`;
- **detalhe:** `admin-sessao-resumo`, `admin-sessao-relogio`, `admin-sessao-reproduzir`, `admin-sessao-bugs-exercitadas`, `admin-sessao-bugs-nao-tocadas`, `admin-sessao-bugs-conta`, `admin-sessao-bug`, `admin-sessao-areas`, `admin-sessao-incidentes`, `admin-sessao-eventos`;
- **bugs:** `admin-bugs-filtro-area`, `admin-bugs-filtro-tipo`, `admin-bugs-filtro-severidade`, `admin-bugs-filtro-frontend`, `admin-bugs-filtro-texto`, `admin-bugs-contador`, `admin-bugs-tabela`, `admin-bug-linha`, `admin-chaos-seed`, `admin-chaos-ver`, `admin-chaos-resultado`, `admin-chaos-erro`, `admin-seeds-conhecidas`;
- **pacotes:** `admin-pacotes-fixos`, `admin-pacotes-proprios`, `admin-pacote-linha`, `admin-pacote-novo`, `admin-pacote-nome`, `admin-pacote-busca`, `admin-pacote-bug`, `admin-pacote-salvar`, `admin-pacote-cancelar`, `admin-pacote-editar`, `admin-pacote-excluir`, `admin-pacote-erro`;
- **usuários:** `admin-usuarios-fixos`, `admin-usuarios-proprios`, `admin-usuarios-contas`, `admin-usuario-linha`, `admin-usuario-nome`, `admin-usuario-pacote`, `admin-usuario-criar`, `admin-usuario-excluir`, `admin-usuario-erro`;
- **confirmação** (excluir): `admin-confirmar`, `admin-confirmar-cancelar`;
- **telas e banco:** `admin-telas-tabela`, `admin-banco-tabela`, `admin-banco-conexao`, `admin-banco-exemplos`.

## Foco de revisão

1. **Tokens cruzados:**
   - o `Authorization: Bearer` e o cookie `gb_access` de um usuário de teste em `/api/admin/me` → 401 "Faça login como admin.";
   - um JWT assinado com a `SECRET_KEY` crua e o payload do admin → 401;
   - o cookie `gb_admin` mandado em `GET /api/cart` e `GET /api/auth/me` → 401 normal do produto;
   - um `fora_do_ar` ativo na sessão cujo `gb_access` vai junto para o admin → o admin responde 200.
   - Teste na Task 1.
2. **Bloqueio de tentativas:**
   - 5 senhas erradas → 401 nas 5;
   - a 6ª, mesmo **certa**, → 429 com `Retry-After` entre 1 e 60;
   - com o `REAL_NOW` 61 s à frente, a senha certa → 200.
   - Teste na Task 1.
3. **Área marcada em respostas de erro, e uma vez só:**
   - `POST /api/cart/items` com corpo inválido (422) marca `checkout`;
   - durante `fora_do_ar`, `GET /api/games` (503) marca `catalogo` e `incidentes`;
   - um token vencido no relógio do login (401) ainda marca a área;
   - 10 requisições paralelas à mesma área → um evento só.
   - Teste na Task 2.
4. **Limite do dia em Brasília:**
   - uma sessão com `started_at` em `2026-03-10T02:30:00Z` (23:30 do dia 09 em Brasília) entra em `de=2026-03-09&ate=2026-03-09` e não em `de=2026-03-10`;
   - outra com `2026-03-10T03:00:00Z` (00:00 do dia 10) entra em `ate=2026-03-10` e não em `ate=2026-03-09`.
   - Teste na Task 4.
5. **Status pelas regras corretas, sem gravar:**
   - uma sessão do `auth_bug_user` (com `AUTH_INATIVIDADE_IGNORADA`) com o relógio do login 31 min à frente aparece `encerrada` com motivo `inatividade`;
   - `revoked_at` continua null no banco;
   - a mesma sessão com 3 h à frente → `duracao_maxima` (a duração vence a inatividade).
   - Teste na Task 4.

---

## Estrutura de arquivos

```
docs/produto/90-guia-de-teste.md                        uma linha sobre o painel (Task 7)
README.md, apps/api/src/bugs/README.md                   o painel (Task 7)
packages/shared/src/admin.ts (novo) + index.ts           contratos do admin
packages/shared/src/locator-policy.ts (novo)             LOCATOR_POLICY (sai do web)
apps/api/
  prisma/schema.prisma (+ migrações 20261213000000_session_events_real_at e 20261213000001_custom_packs_users)
  src/admin/                                             (novo) módulo, guarda, auth, sessões, bugs, pacotes,
                                                         usuários, telas, esquema
  src/areas/                                             (novo) mapa, middleware, serviço
  src/sessions/session-identifier.ts (novo), sessions.service.ts
  src/incidents/incident.middleware.ts                   usa o SessionIdentifier; /api/admin isento
  src/common/request-path.ts (novo)                      caminho normalizado (sai do middleware)
  src/bugs/custom-packs.service.ts (novo), bugs.module.ts
  src/users/custom-users.service.ts, users.module.ts (novos)
  src/auth/auth.service.ts                               login de usuário próprio
  src/test-tools/test-tools.controller.ts                eventos clock_advance e clock_reset
  src/health/health.module.ts (novo), src/app.module.ts, src/configure-app.ts, src/openapi/render.ts
  scripts/export-openapi.ts, openapi.json (sem mudança), openapi-admin.json (novo)
apps/web/
  nginx.conf                                             location /api/admin/ sem o corte 444
  src/App.tsx                                            /admin/* em lazy, fora dos providers do site
  src/admin/                                             (novo) app, cliente, auth, layout, páginas
  src/pages/locator-policy.ts (removido), locator-policy.test.tsx
  src/i18n/pt-BR.ts                                      t.admin
```

---

### Task 1: Admin authentication, guard and product isolation

**Files:**
- Create:
  - `apps/api/src/admin/admin.module.ts`, `admin-auth.service.ts`, `admin-auth.controller.ts`, `admin.guard.ts`, `admin-cookie.ts`;
  - `apps/api/src/health/health.module.ts`;
  - `packages/shared/src/admin.ts`.
- Modify:
  - `apps/api/src/app.module.ts` (importa `AdminModule` e `HealthModule`; o `HealthController` sai do `AppModule`);
  - `apps/api/src/configure-app.ts` (`buildOpenApiDocument` só com os módulos do produto);
  - `apps/api/src/incidents/incident.middleware.ts` (`/api/admin` em `ISENTOS`);
  - `apps/api/src/types/express.d.ts` (`admin?: { expiraEm: Date }`);
  - `packages/shared/src/index.ts`;
  - `apps/web/nginx.conf`.
- Test: `apps/api/test/admin/auth.e2e.spec.ts`, `apps/api/test/admin/isolation.e2e.spec.ts`

**Interfaces:**
- Produces (em `@gamebug/shared`, `admin.ts`):
  - `adminLoginSchema = z.object({ usuario: string 1..64, senha: string 1..128 }).strict()`, `type AdminLogin`;
  - `type AdminMe = { usuario: "admin"; expira_em: string }`;
  - `ADMIN_NAME_REGEX = /^[a-z][a-z0-9_]{2,29}$/`;
  - as mensagens da tabela como constantes: `MSG_ADMIN_CREDENCIAL`, `MSG_ADMIN_TENTATIVAS`, `MSG_ADMIN_LOGIN`.
- Produces (API):
  - `ADMIN_COOKIE = "gb_admin"`, `ADMIN_TOKEN_MS = 8 * 3_600_000`, `ADMIN_MAX_TENTATIVAS = 5`, `ADMIN_JANELA_MS = 60_000` (`admin-cookie.ts` e `admin-auth.service.ts`);
  - `setAdminCookie(res, req, token)`, `clearAdminCookie(res, req)`, `adminTokenFrom(req): string | undefined` (só o cookie; o cabeçalho `Authorization` é ignorado);
  - `AdminAuthService`:
    - `login(usuario: string, senha: string, ip: string): Promise<{ token: string; expiraEm: Date }>`, que lança 401 ou 429;
    - `verify(token: string): Promise<{ jti: string; expiraEm: Date } | null>`;
    - `revoke(jti: string, expiraEm: Date): void`.
  - `AdminGuard`: lê `adminTokenFrom`, chama `verify`, põe `req.admin`; senão 401 "Faça login como admin.". Usado por **todos** os controllers do admin, menos o `login`.
  - `AdminModule`: imports `IncidentsModule` e `SessionsModule`. Os controllers das Tasks 3 a 6 entram nele.
  - `buildOpenApiDocument(app)` passa a usar `SwaggerModule.createDocument(app, config, { include: publicModules(), deepScanRoutes: true })`. `publicModules()` = os imports de `AppModule` (`Reflect.getMetadata("imports", AppModule)`, só os que são classe) menos `AdminModule`.

**Regras:**
- **Chave do token:** `sha256("gamebug-admin:" + SECRET_KEY)`. JWT HS256 com `aud: "gamebug-admin"`, `sub: "admin"`, `jti` aleatório, `exp` = hora real + 8 h. O `verify` usa `currentDate: realNow()` (o `REAL_NOW` injetável), `audience` e `algorithms: ["HS256"]`, e recusa `jti` revogado. Os revogados ficam num `Map<jti, expiraEm>` limpo a cada `verify`.
- **Comparação:** `usuario === "admin"` e a senha por `timingSafeEqual` dos `sha256` dos dois lados (tamanhos iguais).
- **Limite:**
  - guarda por IP os instantes das tentativas **erradas** dos últimos 60 s;
  - com 5 ou mais na janela, qualquer tentativa → 429, com `Retry-After` = segundos até a mais antiga sair da janela (arredondado para cima, mínimo 1);
  - um login certo fora do bloqueio limpa o IP.
- **Rotas** (`@Controller("admin")`, `@ApiTags("Admin")`, `@ApiCookieAuth("admin")` nas protegidas):
  - `POST login` → 200 `AdminMe` + cookie, corpo inválido → 422;
  - `POST logout` (guarda) → 204, revoga o `jti` e apaga o cookie;
  - `GET me` (guarda) → 200 `AdminMe`.
  - Cada rota com descrição em pt-BR, exemplos e todos os status (200/204/401/422/429).
- **Isolamento:**
  - `/api/admin` entra em `ISENTOS` do `IncidentMiddleware`;
  - o `TouchSessionInterceptor` e o `SyncAfterMutationInterceptor` já dependem de `req.session`, que o admin nunca põe: não mudam;
  - **nginx:** um `location /api/admin/` com o mesmo `proxy_pass` e cabeçalhos do `/api/`, e com `error_page 413 = @envio_grande;`, **sem** o `error_page 502 = @queda;`. Um comentário explica: o admin fica fora do corte de conexão dos incidentes.

- [ ] **Step 1: Testes que falham em `auth.e2e.spec.ts`.**
  - **Login certo:** `{usuario:"admin", senha:"admin-teste"}` → 200 com `usuario: "admin"` e `expira_em` ~8 h à frente (tolerância de 5 s). O `Set-Cookie` tem `gb_admin=`, `HttpOnly`, `SameSite=Strict`, `Path=/api/admin`, `Max-Age=28800`, e não tem `Secure`. Com `X-Forwarded-Proto: https` → tem `Secure`.
  - **Erros:**
    - senha errada → 401 "Usuário ou senha inválidos.";
    - `usuario: "Admin"` → 401 com o mesmo texto;
    - corpo sem `senha` → 422.
  - **`me` e logout:**
    - `GET /api/admin/me` com o cookie → 200;
    - sem cookie → 401 "Faça login como admin.";
    - `POST logout` → 204 e `Set-Cookie` apagando `gb_admin`;
    - o mesmo cookie depois → 401.
  - **Validade:** com o `REAL_NOW` trocado por um relógio simulado, 8 h + 1 s depois → 401.
  - **O Foco 2.**
- [ ] **Step 2: Testes que falham em `isolation.e2e.spec.ts`.**
  - **O Foco 1.**
  - **Sem rastro no produto:** `GET /api/admin/me` com o cookie do admin mais o `gb_access` de uma sessão do `qa_user` não muda o `last_seen_at` dessa sessão.
  - **OpenAPI público:**
    - `GET /api/openapi.json` não tem caminho que comece com `/api/admin`, nem a tag `Admin`, nem schema de `components` cujo nome comece com `Admin`;
    - `renderOpenApi(app)` continua igual ao `openapi.json` versionado (o snapshot existente passa sem exportar de novo).
- [ ] **Step 3: Implementar** os arquivos acima, o `HealthModule` e o `include` do OpenAPI público. Rodar os dois specs e o snapshot. Esperado: PASS.

  ```
  corepack pnpm --filter api test -- test/admin test/openapi-snapshot.e2e.spec.ts test/openapi-meta.e2e.spec.ts test/incidents
  corepack pnpm --filter api openapi:check
  ```

  Esperado: `openapi.json atualizado.` (o público não muda nesta etapa).
- [ ] **Step 4: Commit** `feat(api): login do admin e isolamento do produto`.

### Task 2: Exercised areas, session event real time and clock events

**Files:**
- Create:
  - `apps/api/src/areas/areas.ts`, `area-map.ts`, `area.middleware.ts`, `areas.service.ts`, `areas.module.ts`;
  - `apps/api/src/sessions/session-identifier.ts`, `apps/api/src/common/request-path.ts`;
  - `apps/api/prisma/migrations/20261213000000_session_events_real_at/migration.sql`.
- Modify:
  - `apps/api/prisma/schema.prisma` (`SessionEvent`);
  - `apps/api/src/sessions/sessions.service.ts` (`recordEvent` com `realAt`; evento `autenticacao` na criação da sessão);
  - `apps/api/src/sessions/sessions.module.ts` (exporta `SessionIdentifier`);
  - `apps/api/src/incidents/incident.middleware.ts` (usa `SessionIdentifier` e `requestPath`);
  - `apps/api/src/test-tools/test-tools.controller.ts`;
  - `apps/api/src/app.module.ts` (`consumer.apply(AreaMiddleware, IncidentMiddleware).forRoutes("{*splat}")`).
- Test: `apps/api/test/areas/area-map.e2e.spec.ts`, `apps/api/test/areas/areas.e2e.spec.ts`, `apps/api/test/test-tools.e2e.spec.ts` (eventos de relógio), `apps/api/test/sandbox/sandbox.registry.spec.ts` (ajuste, se ler `at`)

**Interfaces:**
- Consumes: `AccessTokenService.verify`, `RefreshTokenService.sessionIdOf`, `SessionsService.findAlive`, `IncidentsService.current`.
- Produces:
  - `SessionEvent` ganha:
    - `realAt DateTime @default(now()) @map("real_at") @db.Timestamptz(3)`, com `///` "Hora real do evento (o admin ordena por ela)";
    - `chave String?`, com `///` "Só nos eventos únicos por sessão (ex.: `area:catalogo`)";
    - `@@unique([sessionId, chave])` e `@@index([sessionId, realAt])`.
    - O `///` do model passa a dizer: "`at` segue o relógio da sessão; `real_at`, a hora real".
  - **Migração:** o SQL gerado pelo `migrate diff`, mais `UPDATE "session_events" SET "real_at" = "at";` logo depois do `ADD COLUMN` (as linhas antigas ficam com o `at`).
  - `requestPath(req: Request): string`: o `caminho()` atual do middleware, movido para `common/request-path.ts`.
  - `SessionIdentifier.identify(req: Request): Promise<TestSession | null>`:
    - o `identify` atual do `IncidentMiddleware`, movido (token com assinatura válida mesmo vencido; na renovação, o cookie de renovação; só sessão não revogada);
    - guarda o resultado em `req.sessaoIdentificada` (`TestSession | null`), para a segunda chamada na mesma requisição não ir ao banco.
  - `AREAS = ["autenticacao","catalogo","checkout","incidentes","notificacoes","profile","rental","subscription"] as const`, `type Area` (`areas.ts`).
  - `NAO_MARCA = "nao_marca"`, e `areaOf(method: string, path: string): Area | typeof NAO_MARCA | null` (`area-map.ts`, puro; `path` já normalizado). `null` = fora do produto (não conta nem para `incidentes`).
  - `AreasService`:
    - `record(sessionId: string, area: Area): Promise<void>`: `createMany({ skipDuplicates: true })` com `kind: "area"`, `area`, `chave: "area:<area>"`, `at: now(session)`, `realAt: new Date()`;
    - um `Set` em memória de `"<sessionId>:<area>"` já gravados evita ir ao banco de novo.
  - `AreaMiddleware`, antes do `IncidentMiddleware`:
    - `areaOf` null → `next()`;
    - sem sessão identificada → `next()`;
    - área (não `NAO_MARCA`) → `record`;
    - `incidents.current(session.id)` não nulo → `record(…, "incidentes")`;
    - depois, `next()`.
    - **Grava na entrada**, então conta com qualquer status da resposta.
  - `SessionsService.recordEvent(session, kind, area?, data?)` grava também `realAt: new Date()`.
  - `SessionsService.create` e `createForAccount` gravam, na mesma criação da sessão, o evento `area` `autenticacao` (com `chave`). É o "login conta" da seção 10.1.
  - `TestToolsController`:
    - `clock/advance` grava `clock_advance` com `data: { segundos, afeta_login }`, com o `at` do relógio **depois** do avanço;
    - `clock/reset` grava `clock_reset` com `data: { deslocamento_anterior_segundos }`.

**Mapa (`areaOf`)**, com método e caminho; `:x` é um segmento qualquer:

| Resultado | Rotas |
| --- | --- |
| `null` (fora do produto) | prefixos `/api/test`, `/api/admin`, `/api/health`, `/api/docs`, `/api/redoc`; `/api/openapi.json`, `/api/openapi.yaml` |
| `nao_marca` | `GET /api/auth/me`, `GET /api/session/flags`, `GET /api/cart`, `GET /api/notifications`, `GET /api/notifications/stream` |
| `autenticacao` | `POST /api/auth/login` (pela criação da sessão), `refresh`, `logout`, `register`, `confirm`, `confirm/resend`, `password/forgot`, `password/reset`; tudo em `/api/inbox` |
| `checkout` | `POST /api/cart/items`, `PATCH`/`DELETE /api/cart/items/:x`, `POST`/`DELETE /api/cart/coupon`, `POST /api/checkout`, tudo em `/api/orders`, `GET /api/library`, `POST /api/library/:x/play` |
| `notificacoes` | `POST /api/notifications/read-all`, `POST /api/notifications/:x/read` |
| `subscription` | `/api/plans`, `/api/subscription` e tudo abaixo |
| `rental` | `/api/rentals` e tudo abaixo |
| `profile` | `/api/profile` e tudo abaixo, `/api/wishlist` e tudo abaixo |
| `catalogo` | `/api/games` e tudo abaixo (inclui avaliações), `GET /api/home`, `GET /api/genres`, `GET /api/platforms` |

Qualquer outro caminho em `/api/` (rota inexistente) devolve `null`.

- [ ] **Step 1: Testes que falham em `area-map.e2e.spec.ts`.**
  - **Cobertura:** monta o app; para cada método e caminho de `buildOpenApiDocument(app).paths` (com `{param}` trocado por `x`), `areaOf` não é `null`, salvo os prefixos de ferramentas de teste e de sistema. A mensagem de falha cita a rota. Esse é o teste "rota do produto sem área".
  - **Catálogo e áreas:** o conjunto das áreas de `CATALOG.all()` é igual a `new Set(AREAS)`.
  - **Casos do mapa:**
    - `GET /api/cart` → `nao_marca`; `POST /api/cart/items` → `checkout`;
    - `GET /api/games/x/reviews` → `catalogo`;
    - `POST /api/library/x/play` → `checkout`;
    - `GET /api/admin/sessions` → `null`; `GET /api/test/clock` → `null`.
- [ ] **Step 2: Testes que falham em `areas.e2e.spec.ts`.** Áreas lidas de `session_events` com `kind = 'area'`.
  - **Critério do §8:** `qa_user` faz login e chama, como o site:
    - `GET /api/auth/me`, `GET /api/session/flags`, `GET /api/cart`, `GET /api/notifications`;
    - `GET /api/games`, `GET /api/games/<id>`, `POST /api/cart/items`.
    - As áreas são exatamente `autenticacao`, `catalogo` e `checkout`.
  - **Só as não marcadoras:** outra sessão só com elas → só `autenticacao`.
  - **O Foco 3.**
  - **Fora do produto:** `GET /api/test/clock` e `GET /api/health` não marcam nada.
  - **Reset:** `POST /api/test/reset` não apaga os eventos `area`.
  - **Visitante:** um visitante sem token em `/api/games` não grava evento.
  - **Hora real:** o `real_at` do evento fica a menos de 5 s da hora real, mesmo com o relógio da sessão avançado 3 dias (o `at` fica 3 dias à frente).
- [ ] **Step 3: Testes que falham para os eventos de relógio** (em `test-tools.e2e.spec.ts`):
  - `POST /api/test/clock/advance {dias:1}` grava `clock_advance` com `data.segundos = 86400` e `data.afeta_login = false`;
  - `clock/reset` grava `clock_reset`;
  - `sandbox_reset` continua sendo gravado, agora com `real_at`.
- [ ] **Step 4: Implementar.** Schema, migração offline, `generate`, identificador, mapa, middleware e eventos. Rodar os specs de áreas, de incidentes (o middleware mudou) e de ferramentas de teste. Esperado: PASS.

  ```
  corepack pnpm --filter api test -- test/areas test/incidents test/test-tools.e2e.spec.ts test/sandbox test/schema.spec.ts
  ```
- [ ] **Step 5: Commit** `feat(api): áreas exercitadas e eventos com hora real`.

### Task 3: Custom packs and custom test users

**Files:**
- Create:
  - `apps/api/src/bugs/custom-packs.service.ts`;
  - `apps/api/src/users/custom-users.service.ts`, `apps/api/src/users/users.module.ts`;
  - `apps/api/src/admin/admin-packs.controller.ts`, `admin-users.controller.ts`;
  - `apps/api/prisma/migrations/20261213000001_custom_packs_users/migration.sql`.
- Modify:
  - `apps/api/prisma/schema.prisma`;
  - `apps/api/src/bugs/bugs.module.ts` (provê e exporta `CustomPacksService`);
  - `apps/api/src/sessions/sessions.service.ts` (`createForCustomUser`, `RevokeReason`);
  - `apps/api/src/auth/auth.service.ts`, `auth.module.ts` (importa `UsersModule`);
  - `apps/api/src/admin/admin.module.ts`, `apps/api/src/app.module.ts`;
  - `packages/shared/src/admin.ts`.
- Test: `apps/api/test/admin/packs.e2e.spec.ts`, `apps/api/test/admin/users.e2e.spec.ts`, `apps/api/test/auth/login.e2e.spec.ts` (casos novos)

**Interfaces:**
- Consumes: `AdminGuard` (Task 1), `CATALOG`/`BUG_CATALOG`, `PACKS`/`BUG_PACKS`, `PROFILES`, `SessionsService.revoke`.
- Produces:
  - **Schema:**
    - `model CustomPack` (`custom_packs`), com `///` "Pacote de bugs próprio, criado no admin. Uma mudança vale no próximo login dos usuários dele.":
      - `name String @id`;
      - `bugs String[]`;
      - `createdAt @map("created_at") timestamptz(3) @default(now())`;
      - `updatedAt @map("updated_at") timestamptz(3)`.
    - `model CustomUser` (`custom_users`), com `///` "Usuário de teste próprio, criado no admin. Entra com a senha comum dos usuários de teste.":
      - `username String @id`;
      - `pack String`, sem FK (o pacote pode ser fixo), com `///` "Nome de um pacote fixo ou próprio";
      - `createdAt`;
      - `@@index([pack])`.
    - O `///` de `revokeReason` ganha `usuario_removido`.
  - **Shared:**
    - `adminPackCreateSchema = z.object({ nome: z.string().regex(ADMIN_NAME_REGEX), bugs: z.array(z.string()).min(1).max(74) }).strict()`;
    - `adminPackUpdateSchema = z.object({ bugs: … }).strict()`;
    - `adminUserCreateSchema = z.object({ usuario: regex, pacote: z.string().min(1) }).strict()`;
    - `type AdminPacks = { fixos: { nome; usuario: string; bugs: string[] }[]; proprios: AdminCustomPack[] }`;
    - `type AdminCustomPack = { nome; bugs: string[]; usuarios: string[]; criado_em: string }`;
    - `type AdminUsers = { fixos: { usuario; tipo: "qa"|"fixed"|"chaos"|"incident"; pacote: string|null }[]; proprios: AdminCustomUser[]; contas: { email; status: "pendente"|"ativa"; criado_em }[] }`;
    - `type AdminCustomUser = { usuario; pacote; criado_em; ultima_sessao: string|null }`.
  - **`CustomPacksService`:**
    - `isFixed(nome): boolean`;
    - `list(): Promise<CustomPack[]>`;
    - `create(nome, bugs): Promise<CustomPack>`;
    - `update(nome, bugs): Promise<CustomPack>`;
    - `remove(nome): Promise<void>`;
    - `bugsOf(nome): Promise<string[] | null>`: fixo → `PACKS`; próprio → linha; senão null.
    - Valida os bugs na ordem da lista e lança o 422 do **primeiro** inválido: repetido, ou inexistente/fora de `drawableCodes()`.
    - Grava os bugs ordenados.
  - **`CustomUsersService`:**
    - `list()`, `create(usuario, pacote)`, `remove(usuario)`;
    - `loginBugs(usuario): Promise<string[] | null>`: null se o usuário próprio não existe; senão os bugs atuais do pacote dele.
    - **`remove`:** revoga as sessões não revogadas com esse `username` (`revoke(id, "usuario_removido")`, que apaga os tokens de renovação) e apaga a linha. As sessões continuam no banco.
  - `SessionsService.createForCustomUser(username: string, bugs: readonly string[]): Promise<TestSession>`:
    - `seed: null`, bugs ordenados, `[]` com `BUGS_ENABLED=false`;
    - grava o evento `autenticacao` da Task 2.
  - **`AuthService.login`**, no ramo sem `@`:
    - `PROFILES` primeiro, sem mudar nada;
    - senão `customUsers.loginBugs(usuario)`: com bugs e a senha comum certa → `createForCustomUser`; senão 401 genérico;
    - a `seed` é ignorada.
  - **Rotas** (`AdminGuard`, tag Admin):
    - `GET /api/admin/packs` → `AdminPacks`;
    - `POST /api/admin/packs` → 201 `AdminCustomPack`;
    - `PUT /api/admin/packs/:nome` → 200;
    - `DELETE /api/admin/packs/:nome` → 204;
    - `GET /api/admin/users` → `AdminUsers`;
    - `POST /api/admin/users` → 201 `AdminCustomUser`;
    - `DELETE /api/admin/users/:usuario` → 204.
    - Status e mensagens da tabela das Restrições. Ordem das checagens: corpo (422) → fixo (403) → existe (404) → conflito (409).
- **Regras:**
  - **Nomes:** o nome do usuário próprio não pode ser chave de `PROFILES`, `admin`, nem outro próprio. O nome do pacote não pode ser chave de `PACKS` nem outro próprio.
  - **Ordem das listas:** fixos na ordem de `PACKS`/`PROFILES`; próprios por nome; contas por `criado_em desc`.
  - **`ultima_sessao`:** o maior `started_at` das sessões com esse `username`.

- [ ] **Step 1: Testes que falham em `packs.e2e.spec.ts`** (login do admin num `beforeAll`).
  - **Lista e criação:**
    - `GET` lista os 9 fixos com o `usuario` (`checkout` → `checkout_bug_user`), e `proprios: []`;
    - `POST {nome:"meu_pacote", bugs:["CHK_TOTAL_CENTAVO","CAT_BUSCA_LENTA"]}` → 201 com os bugs ordenados.
  - **Validação:**
    - `nome: "Ab"`, `"1abc"` e 31 caracteres → 422;
    - `nome: "checkout"` → 409; o mesmo nome próprio de novo → 409;
    - `bugs: []` → 422;
    - `"CAT_BUSCA_LENTA"` duas vezes → 422 "Bug repetido: CAT_BUSCA_LENTA.";
    - `"NAO_EXISTE"` → 422 com o código no `detail`;
    - `"AUTH_EMAIL_DUPLICADO"` (escopo conta) → 422.
  - **Alteração:**
    - `PUT /meu_pacote {bugs:["CAT_BUSCA_LENTA"]}` → 200;
    - `PUT /checkout` → 403;
    - `PUT /nao_tem` → 404.
  - **Exclusão:**
    - com o usuário `u_teste` no pacote → `DELETE` → 409 "Pacote em uso por u_teste.";
    - sem usuário → 204;
    - `DELETE /auth` → 403.
  - **Acesso:** sem o cookie do admin → 401 em todas.
- [ ] **Step 2: Testes que falham em `users.e2e.spec.ts`.**
  - **Lista:** `GET` tem os 12 fixos (`chaos_user` com `tipo: "chaos"` e `pacote: null`) e as contas do cadastro (uma criada por `POST /api/auth/register`).
  - **Criação:**
    - `POST {usuario:"cenario_1", pacote:"meu_pacote"}` → 201 com `ultima_sessao: null`;
    - `qa_user`, `admin` ou repetido → 409;
    - `pacote: "nao_tem"` → 422 com o campo `pacote`;
    - pacote fixo (`"rental"`) é aceito.
  - **Login do usuário próprio:**
    - login com `cenario_1` e a senha comum → 200;
    - a sessão tem os bugs do pacote e `seed: null`, mesmo com `seed: "abc"` no corpo;
    - senha errada → 401 "Usuário ou senha inválidos.";
    - `cenario_x` inexistente → 401.
  - **Mudança vale no próximo login:** `PUT` no pacote com a sessão aberta → a sessão aberta mantém os bugs antigos, e um login novo pega os novos.
  - **Exclusão:**
    - `DELETE /cenario_1` → 204;
    - o token da sessão aberta → 401 em `/api/auth/me`;
    - a sessão fica no banco com `revoke_reason = 'usuario_removido'`;
    - login com `cenario_1` → 401;
    - `DELETE /qa_user` → 403; `DELETE /nao_tem` → 404.
  - **Recriado:** recriar `cenario_1` e chamar `GET /users` → `ultima_sessao` igual à da sessão antiga (histórico por nome, seção 10.9).
- [ ] **Step 3: Casos novos em `login.e2e.spec.ts`:** os usuários fixos continuam iguais (o `chaos_user` com seed sorteia como antes), e `BUGS_ENABLED=false` deixa o usuário próprio sem bugs.
- [ ] **Step 4: Implementar.** Schema, migração offline, `generate`, serviços, login e controllers, com o Swagger completo (descrição, exemplos, 201/204/401/403/404/409/422). Rodar os specs. Esperado: PASS.

  ```
  corepack pnpm --filter api test -- test/admin test/auth test/schema.spec.ts
  ```
- [ ] **Step 5: Commit** `feat(api): pacotes e usuários de teste próprios`.

### Task 4: Admin sessions list and detail

**Files:**
- Create: `apps/api/src/admin/session-status.ts`, `reproduce.ts`, `admin-sessions.service.ts`, `admin-sessions.controller.ts`
- Modify: `apps/api/src/admin/admin.module.ts`, `packages/shared/src/admin.ts`
- Test: `apps/api/test/admin/session-status.spec.ts`, `apps/api/test/admin/reproduce.spec.ts`, `apps/api/test/admin/sessions.e2e.spec.ts`

**Interfaces:**
- Consumes:
  - `IncidentsService.toDto` e `REAL_NOW`;
  - `authNow` (`clock/clock.ts`);
  - `CATALOG`, `PROFILES`, `CustomUsersService` (Task 3);
  - os eventos `area`, `sandbox_reset`, `clock_advance` e `clock_reset` (Task 2).
- Produces (shared):
  - `adminSessionsQuerySchema`:
    - `usuario?: string 1..254`;
    - `seed?: seedSchema`;
    - `de?`, `ate?`: `/^\d{4}-\d{2}-\d{2}$/` e data real;
    - `pagina`: `z.coerce.number().int().min(1).default(1)`;
    - `superRefine` para `de > ate`.
  - `type AdminSessionRow = { id; usuario; inicio; ultimo_acesso; seed: string|null; bugs: number; status: "ativa"|"encerrada"; motivo: string|null }`.
  - `type AdminSessionPage = { itens: AdminSessionRow[]; pagina: number; por_pagina: 20; total: number }`.
  - `type AdminSessionBug = { codigo; area; tipo; severidade; descricao; sintoma; frontend: boolean; area_exercitada: boolean }`.
  - `type AdminSessionDetail = AdminSessionRow & { … }`, com:
    - `tipo_usuario: "qa"|"fixed"|"chaos"|"incident"|"proprio"|"conta"`;
    - `deslocamento_segundos: number`, `deslocamento_login_segundos: number`;
    - `bugs_sessao: AdminSessionBug[]`, `bugs_conta: AdminSessionBug[]`;
    - `areas: { area: string; primeira_vez: string }[]`;
    - `incidentes: { tipo; origem: "comando"|"surpresa"; inicio; fim; status }[]`;
    - `eventos: { tipo: "sandbox_reset"|"clock_advance"|"clock_reset"; real_em: string; relogio_sessao_em: string; dados: Record<string, unknown> }[]`;
    - `reproduzir: string`.
- Produces (API):
  - `sessionStatus(s: Pick<TestSession, "revokedAt"|"revokeReason"|"startedAt"|"lastActivityAt"|"authClockOffsetSeconds">, env: Pick<Env, "SESSION_MAX_HOURS"|"SESSION_IDLE_MINUTES">, agora: Date): { status: "ativa"|"encerrada"; motivo: string|null }`, puro:
    - revogada → `encerrada` com o `revokeReason`;
    - senão, com `authNow(s, agora)`: passou da duração máxima → `duracao_maxima`; passou da inatividade → `inatividade`; senão `ativa`.
    - Sem olhar bugs e sem gravar.
  - `reproduceText(s: { tipo_usuario; usuario; seed: string|null; contaComBugs: boolean }): string`, puro. Textos exatos da tabela das Restrições.
  - `AdminSessionsService.list(q): Promise<AdminSessionPage>` e `detail(id): Promise<AdminSessionDetail>` (404 para id inexistente ou que não é UUID).
  - Rotas: `GET /api/admin/sessions` e `GET /api/admin/sessions/:id`, com `AdminGuard`.
- **Regras:**
  - **Filtros:**
    - `usuario` e `seed` exatos (o `usuario` também casa o e-mail de uma conta, que é o `username` da sessão);
    - `de` → `started_at >= <de>T00:00:00-03:00`; `ate` → `started_at < (<ate> + 1 dia)T00:00:00-03:00`.
  - **Ordem:** `started_at desc`, `id desc`.
  - **`tipo_usuario`:** `accountId` → `conta`; `PROFILES[username]` → o `kind`; senão `proprio` (mesmo removido).
  - **`bugs_conta`:** o `activeBugs` da conta. Os códigos fora do catálogo aparecem com `area`, `tipo` e textos vazios (`""`).
  - **`area_exercitada`:** a área do bug está entre as áreas gravadas da sessão. Vale também para os bugs da conta.
  - **Ordens do detalhe:**
    - `areas` por `real_at`;
    - `eventos` por `real_at`, só os 3 tipos;
    - `incidentes` por `inicio`, pelo `IncidentsService.toDto(row, realNow())`.

- [ ] **Step 1: Testes que falham em `session-status.spec.ts`.**
  - **Casos:**
    - revogada por `logout` → `encerrada`/`logout`;
    - nova → `ativa`/null;
    - relógio do login +31 min → `inatividade`;
    - +3 h → `duracao_maxima`;
    - `SESSION_IDLE_MINUTES: 60` e +31 min → `ativa`.
  - **Limites:** 30 min exatos de inatividade → `ativa` (a regra da Etapa 1 é `>`).
- [ ] **Step 2: Testes que falham em `reproduce.spec.ts`.** Um caso por linha da tabela, com o texto exato.
- [ ] **Step 3: Testes que falham em `sessions.e2e.spec.ts`.** Sessões criadas por login de verdade; `started_at` ajustado pelo Prisma quando o teste precisa.
  - **Paginação e ordem:**
    - 25 sessões → página 1 com 20, `total: 25`, a mais nova primeiro;
    - página 2 com 5.
  - **Filtros e validação:**
    - `usuario=qa_user` não traz `qa_user2` nem o `chaos_user`;
    - `seed=s-1` exata;
    - **o Foco 4**;
    - `de=2026-02-30`, `pagina=0`, `seed=a b` e `de=2026-03-10&ate=2026-03-09` → 422.
  - **Status:** **o Foco 5**; e o logout de verdade → `encerrada`/`logout`.
  - **Detalhe de uma sessão do `chaos_user` com `seed: "cat-0005"`:**
    - a suíte do §8 (catálogo e carrinho);
    - `bugs_sessao` igual ao `active_bugs`;
    - os de `catalogo` e `checkout` com `area_exercitada: true`; os de outras áreas, fora `autenticacao`, com `false`;
    - `reproduzir` = "Entre como `chaos_user` com a seed `cat-0005`.".
  - **Relógio e eventos:**
    - avançar o relógio 3 dias e 2 h, e depois `POST /api/test/reset`;
    - `deslocamento_segundos: 266400`;
    - `eventos` com `clock_advance` e depois `sandbox_reset`, cada um com `real_em` e `relogio_sessao_em` diferentes.
  - **Incidente:** `POST /api/test/incident {tipo:"lentidao", segundos:5}` → `incidentes[0]` com `origem: "comando"`.
  - **Conta do cadastro do domínio `@auth-bug.test`:**
    - `tipo_usuario: "conta"`;
    - `bugs_conta` com os 2 códigos de escopo conta;
    - `bugs_sessao` com o pacote `auth`;
    - filtro `usuario=<email>` acha a sessão.
  - **Critério do §8 (pacote próprio):**
    - criar o pacote com `CHK_TOTAL_CENTAVO` e `CAT_TOTAL_ERRADO`, e o usuário `cenario_8` nele;
    - login;
    - o detalhe mostra exatamente esses 2 bugs;
    - `GET /api/games` nessa sessão devolve um `total` diferente do da sessão do `qa_user` (o `CAT_TOTAL_ERRADO` age).
  - **Erros e acesso:**
    - `GET /sessions/<uuid novo>` e `/sessions/abc` → 404 "Sessão não encontrada.";
    - sem cookie do admin → 401.
  - **Sem efeito no produto:** a leitura do admin não muda o `last_seen_at` nem o `revoked_at` da sessão listada.
- [ ] **Step 4: Implementar.** Rodar os specs. Esperado: PASS.

  ```
  corepack pnpm --filter api test -- test/admin
  ```
- [ ] **Step 5: Commit** `feat(api): sessões no admin`.

### Task 5: Bug catalog and chaos preview

**Files:**
- Create: `apps/api/src/admin/admin-bugs.controller.ts`, `admin-bugs.service.ts`
- Modify: `apps/api/src/admin/admin.module.ts`, `packages/shared/src/admin.ts`
- Test: `apps/api/test/admin/bugs.e2e.spec.ts`

**Interfaces:**
- Consumes:
  - `CATALOG`, `PACKS`, `CustomPacksService.list` (Task 3);
  - `CHAOS_SEEDS` (`bugs/definitions/catalog.ts`);
  - `draw` (`bugs/engine.ts`);
  - `surpriseSchedule` (`incidents/schedule.ts`);
  - `seedSchema`, `ENV`.
- Produces (shared):
  - `type AdminBug = { codigo; area; tipo; severidade; descricao; sintoma; frontend: boolean; escopo: "sessao"|"conta"; pacotes: string[] }`;
  - `type AdminBugs = { total: number; sorteaveis: number; itens: AdminBug[]; seeds_conhecidas: { valem: boolean; chaos_bug_count: number; itens: { codigo: string; seed: string }[] } }`;
  - `adminChaosQuerySchema = z.object({ seed: seedSchema })`;
  - `type AdminChaos = { seed; chaos_bug_count: number; bugs_enabled: boolean; bugs: AdminBug[]; surpresas: { tipo: IncidentType; aviso_segundos: number|null; inicio_segundos: number; fim_segundos: number; atraso_ms: number|null }[] }`.
- **Regras:**
  - **`GET /api/admin/bugs`:**
    - `itens` em `CATALOG.all()` (ordem por código);
    - `pacotes`: os fixos que contêm o código (ordem de `PACKS`), depois os próprios (por nome);
    - `total` = tamanho do catálogo (hoje 76); `sorteaveis` = `drawableCodes().length` (74);
    - `seeds_conhecidas.valem` = `CHAOS_BUG_COUNT === 5`. Os itens vêm sempre; a tela mostra o aviso quando `valem` é false.
  - **`GET /api/admin/chaos?seed=`:**
    - `bugs` = `draw(seed, drawableCodes(), CHAOS_BUG_COUNT)`, mapeados para `AdminBug`, mesmo com `BUGS_ENABLED=false` (a tela avisa);
    - `surpresas` = `surpriseSchedule(seed, "chaos", new Date(0))`, com os instantes em segundos desde o login;
    - seed ausente ou fora do formato → 422.

- [ ] **Step 1: Testes que falham em `bugs.e2e.spec.ts`.**
  - **Catálogo:**
    - `total: 76`, `sorteaveis: 74`;
    - `CHK_TOTAL_CENTAVO.pacotes` = `["checkout"]`; depois de criar o pacote próprio `p_um` com ele, `["checkout","p_um"]`;
    - `AUTH_EMAIL_DUPLICADO` com `escopo: "conta"` e `pacotes: []`;
    - `CAT_FILTRO_PRECO_EXCLUSIVO` com `pacotes: []`.
  - **Seeds conhecidas:**
    - os 3 itens de `CHAOS_SEEDS` e `valem: true`;
    - com `CHAOS_BUG_COUNT: "3"` (env do app de teste) → `valem: false` e `chaos_bug_count: 3`.
  - **Prévia contra o login (critério do §8):**
    - para `cat-0005`, `cat-0002` e uma seed qualquer (`"x-01"`), os códigos de `bugs` são iguais ao `active_bugs` de um login real do `chaos_user` com a mesma seed;
    - com `cat-0005`, inclui `CAT_FILTRO_PRECO_EXCLUSIVO` e `CAT_TOTAL_ERRADO`.
  - **Surpresas:** os tipos e os `inicio_segundos` batem com os incidentes `surpresa` gravados no login com a mesma seed (diferença em relação ao `started_at` com tolerância de 2 s).
  - **Ambiente:**
    - `CHAOS_BUG_COUNT: "3"` → 3 bugs;
    - `BUGS_ENABLED: "false"` → `bugs_enabled: false`, e `bugs` com 5.
  - **Erros e acesso:**
    - `seed=a b` e sem `seed` → 422;
    - sem cookie → 401 nas duas rotas.
- [ ] **Step 2: Implementar.** Rodar o spec. Esperado: PASS.

  ```
  corepack pnpm --filter api test -- test/admin/bugs.e2e.spec.ts
  ```
- [ ] **Step 3: Commit** `feat(api): catálogo de bugs e prévia do chaos_user no admin`.

### Task 6: Screens (locator policy in shared) and database schema

**Files:**
- Create:
  - `packages/shared/src/locator-policy.ts`;
  - `apps/api/src/admin/admin-meta.controller.ts`, `schema-info.ts`, `schema-examples.ts`.
- Modify:
  - `packages/shared/src/index.ts`, `packages/shared/src/admin.ts`;
  - `apps/web/src/pages/locator-policy.test.tsx` (import de `@gamebug/shared`);
  - `apps/api/src/admin/admin.module.ts`;
  - `apps/api/prisma/schema.prisma` (`///` em `GameGenre` e `GamePlatform`, que não têm).
- Delete: `apps/web/src/pages/locator-policy.ts`
- Test: `apps/api/test/admin/meta.e2e.spec.ts`, `apps/api/test/admin/schema-info.spec.ts`, o teste de política do web

**Interfaces:**
- Produces (shared):
  - `type LocatorClass = "com_testid" | "sem_nada"`;
  - `LOCATOR_POLICY: Readonly<Record<string, LocatorClass>>`, com o mesmo conteúdo e o mesmo comentário de hoje (só as telas do site);
  - `type AdminScreens = { telas: { rota: string; classificacao: LocatorClass }[] }`;
  - `type AdminSchema = { tabelas: { nome; descricao: string|null; colunas: { nome; tipo; nulo: boolean; padrao: string|null; descricao: string|null }[] }[]; conexao: { host; porta: number; banco; comando: string }; exemplos: { titulo; sql }[] }`.
- Produces (API):
  - `connectionInfo(databaseUrl: string): AdminSchema["conexao"]`, puro:
    - host, porta (padrão 5432) e banco da URL;
    - `comando` = `docker compose exec db psql -U <usuario> -d <banco>`;
    - **nunca** a senha.
  - `SCHEMA_EXAMPLES` em `schema-examples.ts`, com pelo menos:
    - "Bugs ativos das sessões de uma seed": `SELECT id, username, started_at, active_bugs FROM test_sessions WHERE seed = 'cat-0005' ORDER BY started_at DESC;`
    - "Áreas exercitadas por sessão": `SELECT session_id, area, real_at FROM session_events WHERE kind = 'area' ORDER BY session_id, real_at;`
    - "Áreas que nenhuma sessão de um usuário exercitou": consulta com `unnest(ARRAY['autenticacao', …])` e `NOT EXISTS`.
  - **`GET /api/admin/screens`** → `AdminScreens`, na ordem de `LOCATOR_POLICY`.
  - **`GET /api/admin/schema`** → `AdminSchema`:
    - **colunas:** de `pg_catalog`, com `format_type(atttypid, atttypmod)` para o tipo, `NOT attnotnull` e `pg_get_expr` do padrão. Tabelas do schema `public`, `relkind = 'r'`, menos `_prisma_migrations`, por nome e ordem da coluna;
    - **descrições:** do `Prisma.dmmf.datamodel.models`, os `documentation` do model e dos campos, ligados pelo `dbName ?? name`.

- [ ] **Step 1: Mover o `LOCATOR_POLICY`** para o shared e ajustar o import do teste do web. Rodar o teste. Esperado: PASS, sem mudar asserção.

  ```
  corepack pnpm --filter web test -- src/pages/locator-policy.test.tsx
  ```
- [ ] **Step 2: Testes que falham.**
  - **`schema-info.spec.ts`:** `connectionInfo("postgresql://u:segredo@db:5432/gb")` → `{host:"db", porta:5432, banco:"gb", comando:"docker compose exec db psql -U u -d gb"}`, e `JSON.stringify` do resultado não contém `segredo`.
  - **`meta.e2e.spec.ts`, telas:** `GET /screens` → as entradas de `LOCATOR_POLICY`, com `"/checkout"` → `sem_nada`.
  - **`meta.e2e.spec.ts`, esquema:**
    - `test_sessions` com a descrição do `///` do model;
    - `active_bugs` com `tipo: "text[]"`, `nulo: false` e a descrição "Gabarito da sessão. Nunca é exposto fora do admin.";
    - `session_events.real_at` com `tipo: "timestamp(3) with time zone"`;
    - `custom_packs` e `custom_users` presentes e com descrição;
    - sem `_prisma_migrations`;
    - toda tabela com `descricao` não nula;
    - as chaves de `conexao` são exatamente `banco`, `comando`, `host` e `porta`;
    - os exemplos rodam sem erro no banco de teste (`$queryRawUnsafe` de cada `sql`).
  - **Acesso:** sem cookie → 401.
- [ ] **Step 3: Implementar.** Rodar os specs da API e do web. Esperado: PASS.

  ```
  corepack pnpm --filter api test -- test/admin test/schema.spec.ts
  ```
- [ ] **Step 4: Commit** `refactor: política de localizadores no pacote compartilhado` e `feat(api): telas e esquema do banco no admin`.

### Task 7: Admin Swagger, openapi-admin.json, leak checks and docs

**Files:**
- Modify:
  - `apps/api/src/configure-app.ts` (`buildAdminOpenApiDocument`, o portão das docs e o `SwaggerModule.setup` do admin);
  - `apps/api/src/openapi/render.ts`, `apps/api/scripts/export-openapi.ts`;
  - `apps/api/test/openapi-snapshot.e2e.spec.ts`, `apps/api/test/no-leak.e2e.spec.ts`;
  - `README.md`, `apps/api/src/bugs/README.md`, `docs/produto/90-guia-de-teste.md`.
- Create: `apps/api/openapi-admin.json` (gerado), `apps/api/test/admin/openapi-admin.e2e.spec.ts`

**Interfaces:**
- Consumes: `AdminAuthService.verify`, `adminTokenFrom`, `ADMIN_COOKIE` (Task 1); os controllers das Tasks 1, 3, 4, 5 e 6.
- Produces:
  - `buildAdminOpenApiDocument(app): OpenAPIObject`:
    - `include: [AdminModule]`;
    - título "GameBug Admin API", com a descrição dizendo que é o painel do dono e que revela o gabarito;
    - uma tag `{ name: "Admin", description: … }`;
    - `addCookieAuth("gb_admin", { type: "apiKey", in: "cookie" }, "admin")`.
  - `renderOpenApi(app, doc: "publico" | "admin" = "publico"): string`.
  - O `export-openapi.ts` grava e confere os **dois** arquivos (`openapi.json` e `openapi-admin.json`). O `--check` sai com 1 se qualquer um estiver desatualizado, e a mensagem cita o arquivo.
  - **Portão:** um `app.use(["/api/admin/docs", "/api/admin/openapi.json", "/api/admin/openapi.yaml"], …)` registrado **antes** do `SwaggerModule.setup("api/admin/docs", …)`. Sem um `gb_admin` válido → 401 `application/problem+json` "Faça login como admin.".
  - `SwaggerModule.setup("api/admin/docs", app, () => buildAdminOpenApiDocument(app), { jsonDocumentUrl: "api/admin/openapi.json", yamlDocumentUrl: "api/admin/openapi.yaml", customSiteTitle: "GameBug Admin — Swagger" })`.

- [ ] **Step 1: Testes que falham em `openapi-admin.e2e.spec.ts`.**
  - **Portão:**
    - sem cookie, `/api/admin/docs` e `/api/admin/openapi.json` → 401 com o `detail`;
    - com o cookie → 200.
  - **Conteúdo do documento:**
    - as tags são exatamente `["Admin"]`;
    - todos os caminhos começam com `/api/admin`;
    - estão as 16 operações: `login`, `logout`, `me`, `sessions`, `sessions/{id}`, `bugs`, `chaos`, `packs` (GET e POST), `packs/{nome}` (PUT e DELETE), `users` (GET e POST), `users/{usuario}` (DELETE), `screens` e `schema`.
  - **Cada operação:** descrição, tag `Admin` e a resposta 401 documentada. O login tem 422 e 429 em vez de exigir cookie.
- [ ] **Step 2: Estender os testes de vazamento.**
  - **Snapshot:** `openapi-snapshot.e2e.spec.ts` confere também o `openapi-admin.json`.
  - **`no-leak.e2e.spec.ts`:**
    - o `openapi.json` público não contém `/api/admin`, `gb_admin` nem nenhum código de bug do catálogo;
    - `GET /api/admin/bugs` sem o cookie não devolve código de bug (só o 401).
- [ ] **Step 3: Implementar, exportar e conferir.** Esperado: o check passa; o `openapi.json` público não muda (o diff do git só mostra o `openapi-admin.json` novo).

  ```
  corepack pnpm --filter api openapi:export && corepack pnpm --filter api openapi:check
  git diff --stat apps/api/openapi.json
  ```
- [ ] **Step 4: Documentação.**
  - **`docs/produto/90-guia-de-teste.md`:** uma linha, no começo, exatamente "Existe um painel do dono do site; ele não faz parte do treino." (sem endereço nem senha).
  - **`README.md`**, seção "Painel admin":
    - o endereço `http://localhost:8180/admin`;
    - usuário `admin` e senha da `ADMIN_PASSWORD`;
    - o Swagger do admin em `/api/admin/docs` (depois do login);
    - uma linha por tela (Sessões, Bugs, Pacotes, Usuários, Telas, Banco);
    - as consultas de `SCHEMA_EXAMPLES` e o comando `docker compose exec db psql …`;
    - a aproximação das áreas (o login sempre marca `autenticacao`; as chamadas de toda página não marcam nada).
  - **`apps/api/src/bugs/README.md`**, seção "Painel admin":
    - onde conferir o gabarito de uma sessão;
    - os pacotes próprios ficam no banco (`custom_packs`), não em `packs.ts`;
    - a prévia do `chaos_user` usa o mesmo `draw`.
  - **Ambiente:** conferir que o `docker-compose.yml` repassa a `ADMIN_PASSWORD` (já repassa) e que o `.env.example` a explica. Sem mudança se estiver certo.
- [ ] **Step 5: Rodar a suíte da API, o lint e os tipos.** Esperado: PASS.

  ```
  corepack pnpm --filter api test && corepack pnpm lint && corepack pnpm typecheck
  ```
- [ ] **Step 6: Commit** `feat(api): swagger do admin e openapi-admin.json` e `docs: painel admin`.

### Task 8: Web admin shell: lazy chunk, client, login, layout and guard

**Files:**
- Create:
  - `apps/web/src/admin/AdminApp.tsx` (export default);
  - `apps/web/src/admin/api.ts`, `AdminAuthProvider.tsx`, `RequireAdmin.tsx`, `AdminLayout.tsx`, `useNoIndex.ts`;
  - `apps/web/src/admin/pages/AdminLoginPage.tsx`, `AdminNotFoundPage.tsx`;
  - testes `.test.tsx` ao lado.
- Modify: `apps/web/src/App.tsx`, `apps/web/src/App.test.tsx`, `apps/web/src/i18n/pt-BR.ts` (`t.admin`)

**Interfaces:**
- Consumes: `ApiError` (`api/client.ts`), `AdminMe`/`AdminLogin` (shared), `useMediaQuery`/`MOBILE_QUERY`.
- Produces:
  - **`App.tsx`:**
    - `const AdminApp = lazy(() => import("./admin/AdminApp"))`;
    - `<Routes>` de fora com `path="/admin/*"` → `<Suspense fallback={<p role="status">…</p>}><AdminApp/></Suspense>`, e `path="*"` → `SiteApp`;
    - `SiteApp` = os providers e as rotas de hoje, sem mudança. O admin fica fora do `AuthProvider`, do `ToastProvider` e do `NotificationsProvider`.
  - **`admin/api.ts`:**
    - `adminFetch<T>(path: string, init?: RequestInit): Promise<T>`, com base `/api/admin`, `credentials: "include"`;
    - erros viram `ApiError`, e 204 vira `undefined`;
    - **sem** renovação de token e sem `gb:sessao-expirada`;
    - num 401 fora de `/login`, dispara `ADMIN_EXPIRED_EVENT = "gb:admin-expirou"`;
    - mais `adminPost`, `adminPut`, `adminDelete`.
  - **`useAdminAuth()`:** `{ status: "carregando"|"logado"|"anonimo"; me: AdminMe|null; entrar(usuario, senha): Promise<void>; sair(): Promise<void> }`. O `AdminAuthProvider` lê `GET /admin/me` na montagem e vira `anonimo` no `ADMIN_EXPIRED_EVENT`.
  - **`RequireAdmin`:** anônimo → `<Navigate to="/admin/login?volta=<rota atual>" replace/>`. O login volta para `volta` só se ela começar com `/admin/` e não com `//`; senão vai para `/admin/sessoes`.
  - **`useNoIndex()`:** enquanto o admin está montado, põe `<meta name="robots" content="noindex">` no `head` e o título "GameBug Admin". Tira os dois ao desmontar.
  - **Rotas do `AdminApp`** (relativas a `/admin`):
    - `login`;
    - dentro de `RequireAdmin` + `AdminLayout`: `index` → `<Navigate to="sessoes" replace/>` e `*` → `AdminNotFoundPage`;
    - as Tasks 9 e 10 acrescentam `sessoes`, `sessoes/:id`, `bugs`, `pacotes`, `usuarios`, `telas` e `banco`.
  - **`AdminLayout`:**
    - barra lateral `nav` (`aria-label="Admin"`, `admin-nav`) com "Admin", os links Sessões, Bugs, Pacotes, Usuários, Telas e Banco (`NavLink`, `aria-current`), e "Sair";
    - no celular (`MOBILE_QUERY`), a barra some e o botão "Menu" (`admin-menu-botao`, `aria-expanded`, `aria-controls`) abre e fecha a navegação; navegar fecha;
    - sem cabeçalho, sino nem rodapé do site.
  - **`AdminLoginPage`:**
    - `h1` "Entrar no admin";
    - campos "Usuário" e "Senha" (React Hook Form + Zod, com o `adminLoginSchema`) e o botão "Entrar";
    - o erro da API (`detail`) num `role="alert"` (`admin-login-erro`);
    - logado → vai para `volta`.
  - **Textos:** todos em `t.admin`, no `pt-BR.ts`.

- [ ] **Step 1: Testes que falham** (com `mockApi`; as chaves ficam como `"GET /admin/me"`).
  - **Guarda e volta:**
    - `/admin/bugs` sem login (`me` 401) → mostra "Entrar no admin";
    - entrar (`POST /admin/login` 200 e depois `me` 200) → chega a `/admin/bugs` (conferir pelo `location` de um `MemoryRouter` ou por uma rota de teste).
  - **Erros do login:**
    - 401 → "Usuário ou senha inválidos." no `role="alert"`;
    - 429 → "Muitas tentativas. Tente de novo em 1 minuto.";
    - campos vazios → erros de validação, sem chamar a API.
  - **Volta segura:** `volta=https://exemplo.test` e `volta=//x` → `/admin/sessoes`.
  - **Separado do site:**
    - em `/admin/login`, o `fetch` nunca é chamado com `/api/auth/me` nem com `/api/session/flags`;
    - não há `role="contentinfo"` nem o botão "Notificações".
  - **`useNoIndex`:** com o admin montado, `document.head` tem `meta[name=robots][content=noindex]`; ao desmontar, não tem.
  - **Layout:**
    - os 6 links na ordem;
    - "Sair" chama `POST /admin/logout` e vai para `/admin/login`.
  - **Celular (390 px, `matchMedia` simulado como no `App.test.tsx`):** a navegação fica escondida; "Menu" com `aria-expanded="false"`, e clicar mostra os links.
  - **Cliente (`admin/api.test.ts`):** um 401 em `/sessions` dispara `gb:admin-expirou` e não chama `/api/auth/refresh`; o 204 devolve `undefined`.
  - **`App.test.tsx`:** as rotas do site continuam iguais (testes atuais passam).
- [ ] **Step 2: Implementar.** Rodar os testes do web. Esperado: PASS.

  ```
  corepack pnpm --filter web test
  ```
- [ ] **Step 3: Conferir o pedaço separado no build.** Esperado:
  - existe `dist/assets/AdminApp-*.js`;
  - o `index-*.js` não contém `admin-login-entrar`;
  - `check:bundle` ok.

  ```
  corepack pnpm --filter web build && corepack pnpm --filter web check:bundle
  ls apps/web/dist/assets | grep -i admin
  grep -c "admin-login-entrar" apps/web/dist/assets/index-*.js
  ```
- [ ] **Step 4: Commit** `feat(web): login e layout do admin`.

### Task 9: Web admin pages: sessions (list and detail) and bugs with chaos preview

**Files:**
- Create:
  - `apps/web/src/admin/format.ts`;
  - `apps/web/src/admin/pages/SessionsPage.tsx`, `SessionDetailPage.tsx`, `BugsPage.tsx`, `ChaosPreview.tsx`;
  - testes ao lado.
- Modify: `apps/web/src/admin/AdminApp.tsx` (rotas `sessoes`, `sessoes/:id`, `bugs`), `apps/web/src/i18n/pt-BR.ts`

**Interfaces:**
- Consumes: `adminFetch` (Task 8); `AdminSessionPage`, `AdminSessionDetail`, `AdminUsers`, `AdminBugs`, `AdminChaos` (shared).
- Produces (`format.ts`):
  - `formatRealBr(iso: string): string` → "DD/MM/AAAA HH:MM:SS" em `America/Sao_Paulo`;
  - `formatOffset(segundos: number): string`:
    - 0 → "relógio da sessão: sem deslocamento";
    - senão "relógio da sessão: +" + as partes não nulas entre "N dia(s)", "N h" e "N min", separadas por espaço (266400 → "relógio da sessão: +3 dias 2 h"; 86400 → "+1 dia"; 90 → "+1 min");
  - `formatRelativo(segundos: number): string` → "+1 min 30 s" (para as surpresas).
- **Regras das telas:**
  - **Sessões** (`/admin/sessoes`):
    - os filtros vivem na URL (`useSearchParams`): `usuario`, `seed`, `de`, `ate`, `pagina`;
    - "Usuário" é um `input` com `list` (combobox), com as opções de `GET /admin/users` (fixos e próprios); o e-mail de uma conta pode ser digitado;
    - `de` e `ate` são `type="date"`;
    - "Filtrar" e "Limpar";
    - a tabela tem ID curto (8 primeiros), Usuário, Início, Último acesso, Seed, Bugs, Status e Motivo;
    - a linha inteira é clicável e tem um link no ID para `/admin/sessoes/:id`;
    - paginação "Página N de M" com "Anterior" e "Próxima" (desabilitados nas pontas);
    - erro 422 → o `detail` num `role="alert"`.
  - **Detalhe** (`/admin/sessoes/:id`):
    - **resumo:** usuário, início, último acesso, seed, status e motivo, mais `formatOffset` (`admin-sessao-relogio`);
    - **reproduzir:** o texto num bloco (`admin-sessao-reproduzir`);
    - **bugs:** `h2` "Bugs ativos" com dois grupos, "Em áreas que a sessão exercitou" e "Em áreas que a sessão não tocou", cada bug com código, área, tipo, severidade, descrição, sintoma e "frontend";
    - **bugs da conta:** "Bugs da conta" separado, só se `bugs_conta` não for vazio;
    - **áreas:** com a primeira vez em hora real, mais a nota "O login sempre marca autenticação.";
    - **incidentes e eventos:** os incidentes, e os eventos com a hora real e "relógio da sessão: <data>";
    - **404:** "Sessão não encontrada.".
  - **Bugs** (`/admin/bugs`):
    - **filtros:** área, tipo, severidade, frontend (Todos/Sim/Não) e texto (busca em código, descrição e sintoma, sem diferenciar maiúsculas nem acentos), com as opções tiradas dos dados;
    - **contador:** "N de T" (`T = total`), mais "(74 sorteáveis)" com o `sorteaveis`;
    - **tabela:** com a coluna Pacotes;
    - **seeds conhecidas:** a seção com a tabela bug → seed. Com `valem` false, o aviso "Estas seeds valem só para CHAOS_BUG_COUNT=5 (atual: N).".
  - **`ChaosPreview`:**
    - "Prévia do chaos_user": o campo "Seed" e o botão "Ver sorteio" → `GET /admin/chaos?seed=<seed codificada>`;
    - mostra `CHAOS_BUG_COUNT` e `BUGS_ENABLED`, a lista de bugs e as surpresas (tipo, aviso e início relativos);
    - com `bugs_enabled` false, o aviso "Com BUGS_ENABLED=false, o login não liga nenhum bug.";
    - erro 422 → o `detail` (`admin-chaos-erro`).

- [ ] **Step 1: Testes que falham.**
  - **`format.test.ts`:**
    - `formatRealBr("2026-01-10T12:00:00.000Z")` → "10/01/2026 09:00:00";
    - os casos de `formatOffset` acima;
    - `formatRelativo(90)` → "+1 min 30 s".
  - **`SessionsPage.test.tsx`:**
    - as linhas da resposta, com as datas em Brasília;
    - preencher os 4 filtros e "Filtrar" → chamada `GET /admin/sessions?usuario=qa_user&seed=s1&de=2026-03-09&ate=2026-03-10&pagina=1`;
    - o combobox tem `qa_user` e `cenario_1`;
    - "Próxima" → `pagina=2`, e desabilitado na última;
    - clicar numa linha → `/admin/sessoes/<id>`;
    - 422 → `detail` no alerta.
  - **`SessionDetailPage.test.tsx`:**
    - um bug de `catalogo` dentro do grupo "Em áreas que a sessão exercitou" e um de `rental` em "não tocou" (`within`);
    - "relógio da sessão: +3 dias 2 h";
    - o texto de reproduzir;
    - "Bugs da conta" só aparece quando há;
    - o incidente com "comando";
    - o evento com as duas horas;
    - 404 → mensagem.
  - **`BugsPage.test.tsx`:**
    - "76 de 76";
    - filtrar área `checkout` → "12 de 76";
    - o texto "cupom" acha por descrição;
    - frontend "Sim" só mostra os de frontend;
    - o aviso das seeds com `valem: false`.
  - **`ChaosPreview.test.tsx`:**
    - "Ver sorteio" com `cat-0005` chama a URL certa e lista os bugs e as surpresas ("+3 min 10 s");
    - 422 → o `detail`;
    - `bugs_enabled: false` → o aviso.
- [ ] **Step 2: Implementar.** Rodar os testes do web, o lint e os tipos. Esperado: PASS.

  ```
  corepack pnpm --filter web test && corepack pnpm lint && corepack pnpm typecheck
  ```
- [ ] **Step 3: Commit** `feat(web): sessões e bugs no admin`.

### Task 10: Web admin pages: packs, users, screens and database

**Files:**
- Create:
  - `apps/web/src/admin/ConfirmInline.tsx`;
  - `apps/web/src/admin/pages/PacksPage.tsx`, `PackForm.tsx`, `UsersPage.tsx`, `ScreensPage.tsx`, `SchemaPage.tsx`;
  - testes ao lado.
- Modify: `apps/web/src/admin/AdminApp.tsx` (rotas `pacotes`, `usuarios`, `telas`, `banco`), `apps/web/src/i18n/pt-BR.ts`

**Interfaces:**
- Consumes: `adminFetch`/`adminPost`/`adminPut`/`adminDelete` (Task 8); `AdminPacks`, `AdminBugs`, `AdminUsers`, `AdminScreens`, `AdminSchema`, `adminPackCreateSchema`, `adminUserCreateSchema` (shared).
- Produces:
  - **`ConfirmInline({ pergunta, onConfirmar, onCancelar })`:**
    - um `role="alertdialog"` com a pergunta e os botões "Confirmar" (`admin-confirmar`, que recebe o foco) e "Cancelar" (`admin-confirmar-cancelar`);
    - Esc cancela e devolve o foco ao botão que abriu.
  - **Pacotes** (`/admin/pacotes`):
    - seção "Pacotes fixos" (só leitura: nome, usuário, quantidade de bugs, lista recolhível) e seção "Pacotes próprios" (nome, bugs, usuários, criado em, "Editar" e "Excluir");
    - **"Novo pacote" abre o `PackForm`:**
      - "Nome", e a "Busca" que filtra por código e sintoma;
      - as caixas de marcar dos bugs **sorteáveis** de `GET /admin/bugs` (`escopo === "sessao"`), agrupadas por área (`fieldset` + `legend`), com o contador "N selecionados";
      - "Salvar" → `POST /admin/packs { nome, bugs }` (ordenados); em edição, o nome fica fixo e vai `PUT /admin/packs/:nome { bugs }`;
      - erros da API (409/422) no `role="alert"` (`admin-pacote-erro`);
    - **"Excluir":** abre o `ConfirmInline` "Excluir o pacote <nome>?" → `DELETE`. O 409 "Pacote em uso por …" aparece no alerta.
    - Depois de cada mutação, a lista é relida.
  - **Usuários** (`/admin/usuarios`):
    - três seções: "Usuários de teste fixos" (usuário, tipo, pacote), "Usuários próprios" (usuário, pacote, criado em, última sessão, "Excluir") e "Contas do cadastro" (e-mail, status, criado em);
    - **criar:** "Nome do usuário" + "Pacote" (`select` com os fixos e os próprios de `GET /admin/packs`) + "Criar usuário"; erros no alerta;
    - **excluir:** com o `ConfirmInline` "Excluir o usuário <nome>? As sessões abertas dele serão encerradas.";
    - a nota "Entra com a senha comum dos usuários de teste. Não aparece na lista do login do site.".
  - **Telas** (`/admin/telas`): tabela Rota → Classificação ("Com data-testid" ou "Sem data-testid").
  - **Banco** (`/admin/banco`):
    - um botão por tabela (`aria-expanded`), que mostra a descrição e a tabela de colunas (Nome, Tipo, Nulo, Padrão, Descrição);
    - o bloco "Como conectar" com host, porta, banco e o `comando`;
    - os exemplos de consulta em `<pre>`.

- [ ] **Step 1: Testes que falham.**
  - **`PacksPage.test.tsx`:**
    - os fixos sem "Editar" nem "Excluir";
    - criar: nome `meu_pacote`, buscar "centavo", marcar `CHK_TOTAL_CENTAVO`, "Salvar" → o corpo é `{nome:"meu_pacote", bugs:["CHK_TOTAL_CENTAVO"]}`;
    - o 409 mostra o `detail`;
    - editar manda `PUT /admin/packs/meu_pacote` só com `bugs`;
    - excluir → o alertdialog com o foco em "Confirmar" → `DELETE`;
    - "Cancelar" não chama a API;
    - o 409 de "em uso" aparece;
    - os bugs de escopo conta não aparecem como caixa de marcar.
  - **`UsersPage.test.tsx`:**
    - as três seções;
    - o `select` "Pacote" tem fixos e próprios;
    - criar manda `{usuario, pacote}`;
    - o 409 aparece;
    - excluir só nos próprios, com confirmação.
  - **`ScreensPage.test.tsx`:** a linha `/checkout` com "Sem data-testid".
  - **`SchemaPage.test.tsx`:**
    - a tabela recolhida;
    - clicar mostra a coluna `active_bugs` e o tipo `text[]`;
    - o comando de conexão sem senha;
    - os exemplos aparecem.
- [ ] **Step 2: Implementar.** Rodar os testes do web, o lint, os tipos, o build e o `check:bundle`. Esperado: PASS e "check-bundle: ok".

  ```
  corepack pnpm --filter web test && corepack pnpm lint && corepack pnpm typecheck
  corepack pnpm --filter web build && corepack pnpm --filter web check:bundle
  ```
- [ ] **Step 3: Commit** `feat(web): pacotes, usuários, telas e banco no admin`.

### Task 11: Full verification in Docker and the browser

**Files:**
- Modify: só o que a verificação mostrar quebrado, com um commit `fix:` por problema.

- [ ] **Step 1: Subir tudo do zero e rodar o smoke.** Esperado: smoke OK.

  ```
  docker compose down -v && docker compose up --build -d && ./scripts/smoke.sh
  ```
- [ ] **Step 2: Conferir o admin pela API.** Usar `curl` com um cookie jar contra `http://127.0.0.1:8180`. Esperado:
  - login admin 200;
  - `/api/admin/docs` 401 sem o cookie e 200 com ele;
  - `/api/openapi.json` sem `/api/admin`.
- [ ] **Step 3: Verificação no navegador** (Playwright MCP, `http://127.0.0.1:8180`), desktop e 390×844, com o roteiro do §8 do spec:
  - **Login:** `/admin/sessoes` sem login → login → volta para Sessões. O `head` tem `meta robots noindex`.
  - **Uma sessão real:** numa aba do site, entrar como `chaos_user` com a seed `cat-0005`, abrir o catálogo e pôr um jogo no carrinho.
  - **Sessões:**
    - a lista mostra a sessão;
    - os filtros usuário, seed, de e até funcionam;
    - o detalhe separa os bugs em "exercitou" (catálogo, checkout) e "não tocou", e mostra áreas, eventos e o texto de reproduzir.
  - **Bugs:** os filtros e o contador; a prévia do chaos com `cat-0005` mostra os mesmos bugs do detalhe.
  - **Pacotes e usuários:**
    - criar o pacote `roteiro_8` com 2 bugs, editar, e tentar excluir com o usuário criado (409 visível);
    - criar o usuário `roteiro_user` no pacote;
    - entrar com ele no site e ver o detalhe da sessão com exatamente os 2 bugs;
    - excluir o usuário (a aba do site perde a sessão) e depois o pacote.
  - **Telas, Banco e Sair:**
    - Telas: a tabela;
    - Banco: abrir `test_sessions` e ver os exemplos;
    - "Sair" → volta ao login, e `/admin/sessoes` pede login de novo.
  - **Celular:** no 390×844, o menu "Menu" abre e fecha a navegação, sem rolagem horizontal nas tabelas (rolagem dentro do contêiner da tabela é aceita).
  - **Console:** sem erros de JavaScript (`browser_console_messages`), fora os 401 esperados antes do login.
- [ ] **Step 4: Conferir o isolamento no navegador.**
  - O site público não tem link para `/admin`.
  - Com o `qa_user` logado no site, `fetch("/api/admin/me")` pelo `browser_evaluate` → 401.
  - Com um `fora_do_ar` disparado na sessão do site, o admin continua respondendo.
- [ ] **Step 5: Rodar a suíte inteira.** Esperado: PASS.

  ```
  corepack pnpm test && corepack pnpm lint && corepack pnpm format:check && corepack pnpm typecheck
  corepack pnpm --filter api openapi:check && corepack pnpm --filter web build && corepack pnpm --filter web check:bundle
  ```
- [ ] **Step 6: Commit** dos ajustes, se houver.
