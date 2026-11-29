# GameBug — Etapa 0 (Fundação): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** criar a base técnica do GameBug: monorepo, Docker, banco, API e frontend vazios porém profissionais, Swagger, motor de bugs, sessões gravadas, caixa de areia, relógio de teste e layout base. Esta etapa **não** tem nenhuma funcionalidade de produto (sem login, sem catálogo).

**Arquitetura:** monorepo **pnpm** com `apps/api` (NestJS, em módulos por domínio: `sessions`, `clock`, `bugs`, `sandbox`, `test-tools`, `health`), `apps/web` (React + Vite, servido por nginx, que também faz proxy de `/api` para a API, deixando tudo na mesma origem) e `packages/shared` (schemas Zod e tipos usados pelos dois lados). O motor de bugs é puro e determinístico (seed → bugs). O servidor é o único que sabe quais bugs estão ativos, e o navegador recebe só tokens opacos.

**Stack:** Node.js 22 LTS, TypeScript (strict), pnpm workspaces (via Corepack) · NestJS 10+, `@nestjs/swagger`, `nestjs-zod`, Zod, Prisma, Pino (`nestjs-pino`), helmet, Vitest + Supertest · React 18, Vite, React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS + shadcn/ui (Radix), Vitest + Testing Library · ESLint (typescript-eslint), Prettier, Lefthook (git hooks, como dependência local) · PostgreSQL 16 · Docker Compose, nginx · GitLab CI.

**Spec:** `docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md`. Leia a seção "Leia antes de tudo" e as seções 6, 7, 9.1, 11 e 12 antes de começar.

## Restrições globais

- O GameBug é um **ambiente de treino para QA**. Os bugs são intencionais e nunca devem ser corrigidos (spec, "Leia antes de tudo").
- Nome do projeto: **GameBug**. A pasta e o repositório se chamam `gamebug`.
- **Toda alteração é local ao projeto, nunca global** (spec, regra 7):
  - dependências só no `node_modules` do workspace;
  - pnpm via Corepack, com a versão fixada em `packageManager`;
  - nada de `npm install -g`;
  - `git config --local`;
  - nada de `sudo`, e nada de alterar arquivos fora do repositório (`~/.bashrc`, `/etc`, `~/.claude`).

  Se algo exigir instalação no sistema (Docker, Node, ativar o Corepack), pare e peça ao Matheus.
- Este repositório **não** contém suíte Playwright do produto. Só testes internos (Vitest).
- Idioma: **pt-BR** na interface, na documentação e nas mensagens de erro da API. Os textos do frontend ficam centralizados em `apps/web/src/i18n/pt-BR.ts`.
- Os erros da API seguem o padrão **Problem Details (RFC 9457)**: `application/problem+json` com `type`, `title`, `status`, `detail` (em pt-BR) e, nos erros de validação, `errors: [{ campo, mensagem }]`. Validação inválida → **422**.
- Nenhum código de bug ou lista de bugs ativos pode aparecer em resposta de rota não-admin, cookie, localStorage ou no bundle como texto descritivo.
- Mesma seed ⇒ mesmos bugs, sempre (algoritmo fixado na Tarefa 4; nada de `Math.random` no sorteio).
- Tempos e datas de regra de negócio vêm **sempre** do relógio da sessão (`now(session)`), nunca de `new Date()` direto.
- A API não sobe sem `SECRET_KEY` (mínimo de 32 caracteres) e `ADMIN_PASSWORD`.
- Swagger em `/api/docs`, ReDoc em `/api/redoc`, schema em `/api/openapi.json`. O `openapi.json` é versionado e conferido no CI.
- Aviso fixo no rodapé, com o texto exato: **"Ambiente de treino para QA: jogos, pagamentos e dados fictícios. Não use dados reais."**
- Tudo sobe do zero com `docker compose up --build`.
- TypeScript `strict: true` em todos os pacotes; nada de `any` sem uma justificativa em comentário.
- Commits pequenos, no padrão Conventional Commits (`feat:`, `chore:`, `test:`...).

## Foco de revisão

1. **Seed estranha** (vazia, com espaço, emoji, 33 caracteres ou mais, `ab;DROP`): a API responde 422 com uma mensagem clara. A seed válida casa com `^[A-Za-z0-9_-]{1,32}$`. → teste na Tarefa 4.
2. **Determinismo do sorteio:** o resultado é o mesmo em qualquer máquina ou processo, travado por um valor de referência ("golden"). → teste na Tarefa 4.
3. **`CHAOS_BUG_COUNT` maior que o catálogo** (ou catálogo vazio, como nesta etapa): não quebra; devolve todos os bugs disponíveis (ou nenhum). → teste na Tarefa 4.
4. **Avanço de relógio inválido** (negativo, zero, vazio, texto, mais de 3650 dias no total): 422; avanços válidos se acumulam. → testes nas Tarefas 3 e 6.
5. **Banco fora do ar:** `/api/health` responde 503 com `{"status": "degraded", "database": "error"}` em vez de estourar 500. → teste na Tarefa 2.

---

## Estrutura de arquivos

```
gamebug/
├── CLAUDE.md                      regras permanentes para o Claude Code
├── README.md
├── .env.example
├── docker-compose.yml
├── .gitlab-ci.yml
├── package.json                   packageManager: pnpm@<versão>, scripts de raiz
├── pnpm-workspace.yaml            apps/*, packages/*
├── tsconfig.base.json
├── eslint.config.js, .prettierrc, lefthook.yml
├── docs/
│   ├── superpowers/specs/…        design aprovado
│   ├── superpowers/plans/…        este plano
│   └── produto/00-introducao.md   documentação oficial pública
├── packages/shared/
│   └── src/index.ts, seed.ts, test-tools.ts      schemas Zod e tipos
├── apps/api/
│   ├── Dockerfile
│   ├── prisma/schema.prisma, prisma/migrations/
│   ├── openapi.json               snapshot versionado
│   ├── scripts/export-openapi.ts
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   ├── configure-app.ts       prefixo, Swagger, filtros, segurança
│   │   ├── config/env.ts          schema Zod do ambiente
│   │   ├── common/problem-details.filter.ts
│   │   ├── prisma/prisma.service.ts, prisma.module.ts
│   │   ├── health/health.controller.ts
│   │   ├── clock/clock.ts         funções puras do relógio
│   │   ├── users/profiles.ts      usuários de teste e seus pacotes (só dados)
│   │   ├── bugs/
│   │   │   ├── README.md          aviso e gabarito
│   │   │   ├── catalog.ts, packs.ts, engine.ts, opaque.ts
│   │   │   └── definitions/index.ts   (vazio nesta etapa)
│   │   ├── sessions/sessions.service.ts, sessions.module.ts,
│   │   │   current-session.guard.ts, current-session.decorator.ts
│   │   ├── sandbox/sandbox.registry.ts
│   │   ├── test-tools/test-tools.controller.ts
│   │   └── session-flags/session-flags.controller.ts
│   └── test/                      Vitest (unitários e e2e com Supertest)
└── apps/web/
    ├── Dockerfile, nginx.conf, index.html, vite.config.ts
    └── src/
        ├── main.tsx, App.tsx
        ├── i18n/pt-BR.ts
        ├── api/client.ts
        ├── layout/AppLayout.tsx, Header.tsx, Footer.tsx
        └── pages/HomePage.tsx, DocsPage.tsx, NotFoundPage.tsx
```

---

### Tarefa 1: Monorepo, regras e configuração de ambiente da API

**Arquivos:**

- Criar: `CLAUDE.md`, `README.md`, `.gitignore`, `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `lefthook.yml`, `packages/shared/package.json`, `packages/shared/src/index.ts`, `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/vitest.config.ts`, `apps/api/src/config/env.ts`
- Copiar: o design aprovado para `docs/superpowers/specs/` e este plano para `docs/superpowers/plans/`
- Teste: `apps/api/test/config/env.spec.ts`

**Interfaces:**

- Produz em `config/env.ts`: `envSchema` (Zod) e `type Env`, com:
  - `APP_ENV: "development" | "test" | "production"` (padrão `"development"`);
  - `DATABASE_URL: string` (URL);
  - `SECRET_KEY: string` (mínimo de 32 caracteres);
  - `ADMIN_PASSWORD: string` (mínimo de 8);
  - `BUGS_ENABLED: boolean` (padrão `true`, a partir de `"true"`/`"false"`);
  - `CHAOS_BUG_COUNT: number` (inteiro ≥ 0, padrão 5);
  - `CORS_ORIGINS: string[]` (separado por vírgula, padrão vazio);
  - `PORT: number` (padrão 3000).
- Produz também `function loadEnv(source: Record<string, string | undefined> = process.env): Env`: se algo for inválido, lança um `Error` cuja mensagem lista cada variável inválida pelo nome.

- [ ] **Passo 1: Repositório local.** `git init`; `git config --local user.name` e `user.email` com os dados do Matheus (nunca `--global`). Se o comando `pnpm` não existir, use `corepack pnpm`; se o Corepack não estiver ativo, peça ao Matheus, sem ativar globalmente por conta própria. `.gitignore`: `node_modules`, `dist`, `.env`, `coverage`.
- [ ] **Passo 2: `CLAUDE.md`**, em pt-BR, com as seções:
  1. "O que é este projeto": ambiente de treino de QA; o site é o alvo dos testes (resumo do "Leia antes de tudo" do design, com as regras 1 a 6);
  2. "Só local, nunca global": a regra 7 do design, na íntegra;
  3. "Postura": desenvolvedor sênior, melhores práticas e a tabela de ferramentas do design;
  4. "Antes de cada etapa": ler o design e o plano da etapa; documentação de produto primeiro; critério de pronto da seção 12;
  5. "Comandos": preenchido conforme as tarefas forem criando os comandos.
- [ ] **Passo 3: `README.md`.** A primeira linha deixa claro que é um ambiente de treino para QA, sem dados reais. Depois: pré-requisitos (Docker e Node 22 com Corepack), como subir (`cp .env.example .env && docker compose up --build`), URLs (site, `/api/docs`) e links para o design.
- [ ] **Passo 4: Workspace.**
  - `package.json` de raiz com `packageManager`, `engines.node: ">=22"` e os scripts `lint`, `format:check`, `typecheck`, `test` e `build` (via `pnpm -r`).
  - `tsconfig.base.json` com `strict`, `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes`.
  - ESLint com typescript-eslint (type-checked) e Prettier.
  - Lefthook como devDependency, rodando lint e format nos arquivos alterados no pre-commit. `pnpm exec lefthook install` instala o hook só neste repositório.
- [ ] **Passo 5: Escrever os testes que falham**

```ts
const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db", SECRET_KEY: "x".repeat(32), ADMIN_PASSWORD: "senha-admin" };

it("falha sem SECRET_KEY", () => {
  const { SECRET_KEY: _omit, ...sem } = base;
  expect(() => loadEnv(sem)).toThrow(/SECRET_KEY/);
});
it("falha com SECRET_KEY de 31 caracteres", () => expect(() => loadEnv({ ...base, SECRET_KEY: "x".repeat(31) })).toThrow(/SECRET_KEY/));
it("falha sem ADMIN_PASSWORD", ...);                      // toThrow(/ADMIN_PASSWORD/)
it("falha com CHAOS_BUG_COUNT negativo", ...);            // "-1" -> toThrow(/CHAOS_BUG_COUNT/)
it("lista todas as variáveis inválidas de uma vez", ...); // sem SECRET_KEY e sem ADMIN_PASSWORD -> a mensagem contém as duas
it("aplica os padrões", () => {
  expect(loadEnv(base)).toMatchObject({ APP_ENV: "development", BUGS_ENABLED: true, CHAOS_BUG_COUNT: 5, PORT: 3000, CORS_ORIGINS: [] });
});
it("BUGS_ENABLED='false' vira false", ...);
```

- [ ] **Passo 6: Rodar e ver falhar.** `pnpm --filter api test -- env` → FAIL (módulo inexistente).
- [ ] **Passo 7: Implementar `envSchema` e `loadEnv`.**
- [ ] **Passo 8: Rodar e ver passar.** `pnpm lint` e `pnpm typecheck` também precisam passar.
- [ ] **Passo 9: Commit.** `chore: monorepo, CLAUDE.md e validação do ambiente da API`

---

### Tarefa 2: App NestJS, Prisma, Swagger, erros padronizados e health

**Arquivos:**

- Criar: `apps/api/src/main.ts`, `app.module.ts`, `configure-app.ts`, `common/problem-details.filter.ts`, `prisma/prisma.service.ts`, `prisma/prisma.module.ts`, `health/health.controller.ts`, `apps/api/prisma/schema.prisma`, `apps/api/test/setup.ts`, `apps/api/test/helpers/create-test-app.ts`
- Teste: `apps/api/test/health.e2e.spec.ts`, `openapi-meta.e2e.spec.ts`, `problem-details.e2e.spec.ts`

**Interfaces:**

- Consome: `loadEnv()`.
- Produz:
  - `function configureApp(app: INestApplication): void`, que configura:
    - o prefixo global `api`;
    - o `ZodValidationPipe` global (`nestjs-zod`), respondendo **422**;
    - o `ProblemDetailsFilter` global;
    - o `helmet`;
    - o CORS a partir de `CORS_ORIGINS`;
    - o logger Pino;
    - o Swagger em `api/docs` e `api/openapi.json`;
    - o ReDoc em `api/redoc` (página HTML simples que carrega o ReDoc apontando para `/api/openapi.json`).
  - `const OPENAPI_TAGS` (em `configure-app.ts`), em ordem: Autenticação, Catálogo, Carrinho e Checkout, Aluguel, Assinatura, Biblioteca, Perfil, Lista de desejos, Caixa de e-mail, Notificações, Ferramentas de teste, Sistema. Cada tag tem descrição em pt-BR. Tags sem rotas são aceitas.
  - `function buildOpenApiDocument(app: INestApplication): OpenAPIObject`, com título "GameBug API" e descrição em pt-BR dizendo que é a API de um ambiente de treino de QA. Reutilizada na Tarefa 7.
  - `class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy`.
  - `GET /api/health` (tag Sistema): executa `SELECT 1`; sucesso → 200 `{"status":"ok","database":"ok"}`; erro → 503 `{"status":"degraded","database":"error"}`.
  - `createTestApp(overrides?)`: sobe o app com `configureApp` contra o banco de `TEST_DATABASE_URL`. O `test/setup.ts` roda `prisma migrate reset --force --skip-seed` uma vez por execução e limpa as tabelas (truncate) entre os testes.

- [ ] **Passo 1: Escrever os testes que falham**

```ts
it("health ok", async () => {
  const r = await request(app.getHttpServer()).get("/api/health");
  expect(r.status).toBe(200);
  expect(r.body).toEqual({ status: "ok", database: "ok" });
});
it("health com banco fora responde 503", async () => {
  // createTestApp com PrismaService cujo $queryRaw rejeita
  expect(r.status).toBe(503);
  expect(r.body).toEqual({ status: "degraded", database: "error" });
});
it("swagger, redoc e openapi respondem", async () => {
  // /api/docs 200; /api/redoc 200 (HTML contém "redoc"); /api/openapi.json:
  expect(schema.info.title).toBe("GameBug API");
  expect(schema.tags[0].name).toBe("Autenticação");
  expect(schema.tags.map((t) => t.name)).toContain("Ferramentas de teste");
});
it("rota inexistente devolve problem+json em pt-BR", async () => {
  const r = await request(server).get("/api/nao-existe");
  expect(r.status).toBe(404);
  expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
  expect(r.body).toMatchObject({ status: 404, title: "Não encontrado" });
});
it("cabeçalhos de segurança presentes", ...);     // x-content-type-options: nosniff
```

- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.** Nesta tarefa, o `schema.prisma` tem só o datasource e o generator.
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit.** `feat: API NestJS com Swagger, Problem Details e health check`

---

### Tarefa 3: Sessão gravada e relógio de teste

**Arquivos:**

- Modificar: `apps/api/prisma/schema.prisma` (+ migração `sessoes`)
- Criar: `apps/api/src/clock/clock.ts`
- Teste: `apps/api/test/clock/clock.spec.ts`

**Interfaces:**

- Modelo Prisma `TestSession` (tabela `test_sessions`):
  - `id String @id @default(uuid()) @db.Uuid`
  - `username String`
  - `seed String?`
  - `activeBugs String[]` (nunca exposto fora do admin)
  - `nonce String` (16 caracteres hexadecimais aleatórios)
  - `clockOffsetSeconds Int @default(0)` (CHECK ≥ 0 em SQL na migração)
  - `startedAt DateTime @default(now()) @db.Timestamptz`
  - `lastSeenAt DateTime @db.Timestamptz`
  - relação `events`
- Modelo `SessionEvent` (tabela `session_events`):
  - `id Int @id @default(autoincrement())`
  - `sessionId` (FK com `onDelete: Cascade`)
  - `at DateTime @db.Timestamptz`
  - `kind String`, `area String?`, `data Json @default("{}")`
  - índice em `[sessionId, at]`
- Em `clock/clock.ts`, funções puras:
  - `type ClockState = { clockOffsetSeconds: number }`
  - `const MAX_OFFSET_SECONDS = 3650 * 86400`
  - `class InvalidClockAdvanceError extends Error`
  - `function now(state: ClockState, realNow: Date = new Date()): Date`
  - `function advance(state: ClockState, delta: { days?: number; hours?: number; minutes?: number }): number`: devolve o novo `clockOffsetSeconds`. Os valores precisam ser inteiros e não negativos, com total maior que zero, e o resultado não pode passar de `MAX_OFFSET_SECONDS`. Fora disso, lança `InvalidClockAdvanceError`.

- [ ] **Passo 1: Escrever os testes que falham**

```ts
const real = new Date("2026-01-10T12:00:00Z");
it("sem deslocamento é a hora real", () => expect(now({ clockOffsetSeconds: 0 }, real)).toEqual(real));
it("avanços acumulam", () => {
  let s = { clockOffsetSeconds: 0 };
  s = { clockOffsetSeconds: advance(s, { days: 8 }) };
  s = { clockOffsetSeconds: advance(s, { hours: 2 }) };
  expect(now(s, real).toISOString()).toBe("2026-01-18T14:00:00.000Z");
});
it.each([{ days: -1 }, {}, { days: 0 }, { days: 3651 }, { days: 1.5 }])("avanço inválido %o", (d) =>
  expect(() => advance({ clockOffsetSeconds: 0 }, d)).toThrow(InvalidClockAdvanceError));
it("estouro acumulado é recusado", () =>
  expect(() => advance({ clockOffsetSeconds: 3000 * 86400 }, { days: 700 })).toThrow(InvalidClockAdvanceError));
```

- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** os modelos, a migração (`pnpm --filter api exec prisma migrate dev --name sessoes`, acrescentando o CHECK em SQL) e o `clock.ts`.
- [ ] **Passo 4: Rodar e ver passar.** Conferir também que `prisma migrate reset --force` recria tudo do zero no banco de teste.
- [ ] **Passo 5: Commit.** `feat: modelo de sessão de teste e relógio por sessão`

---

### Tarefa 4: Motor de bugs (catálogo, pacotes, sorteio e tokens opacos) e perfis de usuário

**Arquivos:**

- Criar: `apps/api/src/bugs/README.md`, `catalog.ts`, `packs.ts`, `engine.ts`, `opaque.ts`, `definitions/index.ts`, `apps/api/src/users/profiles.ts`, `packages/shared/src/seed.ts`
- Teste: `apps/api/test/bugs/catalog.spec.ts`, `engine.spec.ts`, `opaque.spec.ts`, `apps/api/test/users/profiles.spec.ts`

**Interfaces:**

- `packages/shared/src/seed.ts`: `const SEED_REGEX = /^[A-Za-z0-9_-]{1,32}$/` e `const seedSchema = z.string().regex(SEED_REGEX, "Seed inválida: use de 1 a 32 caracteres entre letras, números, '_' e '-'.")`.
- `catalog.ts`:
  - `type BugType = "funcional" | "calculo" | "visual" | "desempenho" | "intermitente" | "api" | "validacao" | "acessibilidade" | "resiliencia"`
  - `type Severity = "baixa" | "media" | "alta" | "critica"`
  - `interface BugDefinition { readonly code: string; readonly area: string; readonly type: BugType; readonly severity: Severity; readonly description: string; readonly symptom: string; readonly frontend: boolean }`, com `code` em MAIÚSCULAS_COM_UNDERSCORE.
  - `class BugCatalog`, com:
    - `register(bug)`: lança `Error` se o código ou o sintoma já existir, ou se o código estiver fora do padrão;
    - `get(code)`;
    - `all()`, ordenado por código;
    - `codes(): string[]`, ordenado.
  - `const CATALOG: BugCatalog`, preenchido por `definitions/index.ts` (vazio nesta etapa).
- `packs.ts`:
  - `const PACKS: Readonly<Record<"checkout" | "rental" | "subscription" | "visual" | "slow" | "flaky", readonly string[]>>`, vazios nesta etapa;
  - `function validatePacks(catalog: BugCatalog, packs = PACKS): void`, que lança `Error` se um pacote tiver código inexistente.
- `engine.ts`:
  - `function newSeed(): string`: 8 caracteres hexadecimais (`randomBytes(4)`).
  - `function draw(seed: string, codes: readonly string[], n: number): string[]`, com **algoritmo fixo** (o determinismo é requisito):

```ts
const seedToInt = (s: string) => createHash("sha256").update(s).digest().readUInt32BE(0);
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// draw: arr = [...codes].sort(); rng = mulberry32(seedToInt(seed));
// Fisher–Yates de i = arr.length - 1 até 1: j = Math.floor(rng() * (i + 1)); troca arr[i] e arr[j];
// retorna arr.slice(0, Math.min(n, arr.length)).sort()
```

  - `function roll(seed: string, key: string, counter: number): number`: o sha256 de `` `${seed}:${key}:${counter}` ``, lendo os primeiros 4 bytes com `readUInt32BE(0)` e dividindo por `2 ** 32`. Serve para bugs intermitentes determinísticos.
  - `function isActive(session: { activeBugs: readonly string[] }, code: string, env: Pick<Env, "BUGS_ENABLED">): boolean`.
- `opaque.ts`:
  - `const TOKEN_SLOTS = 32`;
  - `function tokenFor(nonce: string, code: string): string`: os 16 primeiros caracteres hexadecimais do sha256 de `` `${nonce}:${code}` ``;
  - `function frontendTokens(session: { nonce: string; activeBugs: readonly string[] }, catalog: BugCatalog): string[]`: os tokens dos bugs `frontend: true` ativos, completados com tokens aleatórios até `TOKEN_SLOTS` e embaralhados com `crypto`. A lista sempre tem 32 itens.
- `users/profiles.ts`:
  - `type ProfileKind = "qa" | "fixed" | "chaos" | "incident"`;
  - `interface TestUserProfile { username: string; kind: ProfileKind; pack: keyof typeof PACKS | null }`;
  - `const PROFILES: Readonly<Record<string, TestUserProfile>>` com `qa_user` (qa), `checkout_bug_user` (fixed/checkout), `rental_bug_user` (fixed/rental), `subscription_bug_user` (fixed/subscription), `visual_bug_user` (fixed/visual), `slow_user` (fixed/slow), `flaky_user` (fixed/flaky), `unstable_user` (incident) e `chaos_user` (chaos).

- [ ] **Passo 1: Criar o `bugs/README.md`.** Ele começa com o aviso: "⚠️ Os desvios deste módulo são PROPOSITAIS. Este é o gabarito do ambiente de treino de QA. Não corrija, não remova e não 'limpe' nenhum bug sem pedido explícito do Matheus." Em seguida:
  - como criar um bug: definição em `definitions/<area>.ts`, registro no catálogo, uso via `isActive` e teste com o bug ligado e desligado;
  - uma tabela-gabarito vazia, com as colunas código, área, tipo, sintoma e usuários.

  Cada arquivo `.ts` do módulo começa com um comentário de uma linha repetindo o aviso.
- [ ] **Passo 2: Escrever os testes que falham**

```ts
const codes = ["BUG_A","BUG_B","BUG_C","BUG_D","BUG_E","BUG_F","BUG_G","BUG_H","BUG_I","BUG_J"];

it("valor de referência do sorteio (golden)", () => {
  expect(draw("abc123", codes, 4)).toEqual(["BUG_A", "BUG_D", "BUG_E", "BUG_G"]);
  expect(draw("zzz", codes, 4)).toEqual(["BUG_A", "BUG_C", "BUG_D", "BUG_E"]);
});
it("independe da ordem de entrada", () => expect(draw("abc123", [...codes].reverse(), 4)).toEqual(draw("abc123", codes, 4)));
it("n maior que o catálogo devolve tudo", () => expect(draw("x", codes, 99)).toEqual(codes));
it("catálogo vazio devolve vazio", () => expect(draw("x", [], 5)).toEqual([]));
it("roll é determinístico (golden)", () => expect(roll("abc123", "checkout", 0)).toBeCloseTo(0.22964022681117058, 12));
it.each(["", " ", "a b", "😀", "x".repeat(33), "ab;DROP"])("seed inválida %j", (s) => expect(seedSchema.safeParse(s).success).toBe(false));
it("newSeed gera seed válida", () => expect(SEED_REGEX.test(newSeed())).toBe(true));
it("catálogo rejeita código duplicado", ...);
it("catálogo rejeita sintoma duplicado", ...);
it("catálogo rejeita código fora do padrão", ...);   // "bug-a"
it("pacote com código inexistente falha", ...);
it("frontendTokens: sempre 32, contém o token do bug ativo, sem texto descritivo", () => {
  const toks = frontendTokens({ nonce: "n1", activeBugs: ["BUG_VISUAL"] }, catalogoComBugFrontend);
  expect(toks).toHaveLength(32);
  expect(toks).toContain(tokenFor("n1", "BUG_VISUAL"));
  expect(toks.join()).not.toMatch(/BUG/);
});
it("isActive respeita BUGS_ENABLED", ...);
it("9 perfis, e todo pacote de perfil fixed existe em PACKS", ...);
```

- [ ] **Passo 3: Rodar e ver falhar.**
- [ ] **Passo 4: Implementar.**
- [ ] **Passo 5: Rodar e ver passar.**
- [ ] **Passo 6: Commit.** `feat: motor de bugs determinístico com tokens opacos e perfis de teste`

---

### Tarefa 5: Criação de sessão, eventos e caixa de areia

**Arquivos:**

- Criar: `apps/api/src/sessions/sessions.service.ts`, `sessions.module.ts`, `apps/api/src/sandbox/sandbox.registry.ts`
- Teste: `apps/api/test/sessions/sessions.service.spec.ts`, `apps/api/test/sandbox/sandbox.registry.spec.ts`

**Interfaces:**

- Consome: `PROFILES`, `PACKS`, `CATALOG`, `draw`, `newSeed`, `seedSchema`, `now`, `PrismaService`, `Env`.
- Produz `SessionsService` (injetável), com:
  - `create(username: string, seed?: string): Promise<TestSession>`:
    - perfil desconhecido → `UnknownProfileError`;
    - bugs ativos por perfil: `qa` e `incident` → `[]`; `fixed` → `[...PACKS[pack]].sort()`; `chaos` → `draw(seed ?? newSeed(), CATALOG.codes(), env.CHAOS_BUG_COUNT)`, com a seed gravada;
    - com `BUGS_ENABLED=false`, sempre `[]`;
    - a seed só vale para `chaos`, onde é validada com `seedSchema` (inválida → `InvalidSeedError`); nos outros perfis, é ignorada e gravada como `null`;
    - `nonce` com 16 caracteres hexadecimais aleatórios.
  - `recordEvent(session: TestSession, kind: string, area?: string, data?: Record<string, unknown>): Promise<SessionEvent>`, com `at = now(session)`.
  - `touch(sessionId: string): Promise<void>`: atualiza `lastSeenAt` com a hora real.
  - `setClockOffset(sessionId: string, seconds: number): Promise<TestSession>`.
- Produz o provider `SandboxRegistry` em `sandbox.registry.ts`:
  - `type ResetHandler = (session: TestSession) => Promise<void>`;
  - `register(name: string, fn: ResetHandler): void`, que lança `Error` se o nome já existir;
  - `reset(session: TestSession): Promise<string[]>`: chama os handlers na ordem de registro, devolve os nomes e grava o evento `kind: "sandbox_reset"`.

  As próximas etapas registram um handler por área (carrinho, biblioteca...).
- Os usuários reais, cadastrados na Etapa 1, vão usar o perfil `qa`.

- [ ] **Passo 1: Escrever os testes que falham** (contra o banco de teste)

```ts
it("qa_user sem bugs", async () => expect((await svc.create("qa_user")).activeBugs).toEqual([]));
it("fixo recebe o pacote ordenado", ...);          // PACKS.checkout trocado no teste por ["BUG_B","BUG_A"] -> ["BUG_A","BUG_B"]
it("chaos com seed reproduz", async () => {
  const a = await svc.create("chaos_user", "abc123"); const b = await svc.create("chaos_user", "abc123");
  expect(a.activeBugs).toEqual(b.activeBugs); expect(a.seed).toBe("abc123"); expect(a.id).not.toBe(b.id);
});
it("chaos sem seed gera e grava uma seed válida", ...);
it("seed ignorada fora do chaos", async () => expect((await svc.create("qa_user", "abc")).seed).toBeNull());
it("seed inválida no chaos", ...);                 // "a b" -> InvalidSeedError
it("perfil desconhecido", ...);                    // "fulano" -> UnknownProfileError
it("BUGS_ENABLED=false zera bugs", ...);
it("nonce único por sessão", ...);
it("evento usa o relógio da sessão", ...);         // offset de 2 dias -> evento.at ≈ real + 2 dias
it("reset chama os handlers em ordem e grava evento", ...);
it("handler duplicado falha", ...);
```

- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit.** `feat: criação de sessão por perfil, eventos e caixa de areia`

---

### Tarefa 6: Rotas de ferramentas de teste e de flags de sessão

**Arquivos:**

- Criar: `apps/api/src/sessions/current-session.guard.ts`, `current-session.decorator.ts`, `apps/api/src/test-tools/test-tools.controller.ts`, `apps/api/src/session-flags/session-flags.controller.ts`, `packages/shared/src/test-tools.ts`
- Modificar: `apps/api/src/app.module.ts`
- Teste: `apps/api/test/test-tools.e2e.spec.ts`, `session-flags.e2e.spec.ts`, `no-leak.e2e.spec.ts`

**Interfaces:**

- `CurrentSessionGuard`:
  - **nesta etapa, sempre responde 401** (problem+json com `detail: "Não autenticado."`). A autenticação chega na Etapa 1, que troca a implementação pela leitura do token;
  - o decorator `@CurrentSession()` injeta a `TestSession` colocada pelo guard em `request.session`;
  - nos testes, o guard é substituído (`overrideGuard`) por outro que carrega uma sessão criada com `SessionsService.create`;
  - **não criar nenhuma rota de login provisória.**
- `packages/shared/src/test-tools.ts`:
  - `clockAdvanceSchema = z.object({ dias: z.number().int().min(0).default(0), horas: ..., minutos: ... }).refine(total > 0)`;
  - `clockStateSchema = z.object({ agora: z.string().datetime({ offset: true }), deslocamento_segundos: z.number().int() })`.
- Rotas da tag "Ferramentas de teste" (todas com o guard, descrições em pt-BR e exemplos no Swagger):
  - `GET /api/test/clock` → `clockState`;
  - `POST /api/test/clock/advance`, com corpo `clockAdvance` → 200 `clockState`. Inválido (inclusive estourar o total de 3650 dias) → 422 com `detail: "Avanço inválido: informe um valor positivo de até 3650 dias no total."`;
  - `POST /api/test/clock/reset` → 200 `clockState`;
  - `POST /api/test/reset` → `{"resetado": true}`.
- Rota da tag "Sistema", com o guard: `GET /api/session/flags` → `{"nonce": string, "tokens": string[]}`. Devolve 32 tokens, e a descrição é neutra ("Configuração de apresentação da sessão"), sem mencionar bugs.
- Um interceptor global chama `SessionsService.touch()` em toda requisição com sessão.
- As respostas usam DTOs próprios; a entidade `TestSession` nunca é serializada diretamente.

- [ ] **Passo 1: Escrever os testes que falham**

```ts
it("sem sessão: 401", async () => expect((await request(appSemOverride).get("/api/test/clock")).status).toBe(401));
it("avançar 8 dias", async () => {
  const r = await agent.post("/api/test/clock/advance").send({ dias: 8 });
  expect(r.status).toBe(200); expect(r.body.deslocamento_segundos).toBe(8 * 86400);
});
it.each([{ dias: -1 }, {}, { dias: 0 }, { dias: 4000 }, { dias: "dez" }])("avanço inválido %o -> 422", async (b) =>
  expect((await agent.post("/api/test/clock/advance").send(b)).status).toBe(422));
it("reset do relógio volta a 0", ...);
it("reset da caixa de areia", async () => expect((await agent.post("/api/test/reset")).body).toEqual({ resetado: true }));
it("flags: 32 tokens", ...);
it("nenhuma rota pública vaza código de bug", async () => {
  // sessão com activeBugs ["BUG_SECRETO_X"]; percorre TODAS as rotas GET do openapi.json (menos admin)
  // e as rotas de teste; nenhum corpo, cabeçalho ou Set-Cookie contém "BUG_SECRETO_X" nem "activeBugs"
});
```

- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.** Rodar também `pnpm --filter api test`, `pnpm lint` e `pnpm typecheck`: tudo verde.
- [ ] **Passo 5: Commit.** `feat: rotas de relógio, reset e flags opacas da sessão`

---

### Tarefa 7: Snapshot do OpenAPI

**Arquivos:**

- Criar: `apps/api/scripts/export-openapi.ts`, `apps/api/openapi.json`
- Teste: `apps/api/test/openapi-snapshot.e2e.spec.ts`

**Interfaces:**

- `pnpm --filter api openapi:export` grava o `openapi.json` (chaves ordenadas, indentação de 2 espaços) usando `buildOpenApiDocument`.
- `pnpm --filter api openapi:check` sai com código 1 e a mensagem "openapi.json desatualizado: rode pnpm --filter api openapi:export" quando houver diferença.

- [ ] **Passo 1: Escrever o teste que falha:** "snapshot atualizado" compara o documento gerado com o arquivo versionado.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar o script e gerar o arquivo.**
- [ ] **Passo 4: Rodar e ver passar.** Depois, mudar a descrição de uma rota e conferir que `openapi:check` falha. Reverter a mudança.
- [ ] **Passo 5: Commit.** `chore: snapshot versionado do openapi.json`

---

### Tarefa 8: Frontend: layout base, textos, aviso e página de documentação

**Arquivos:**

- Criar: `apps/web/package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/i18n/pt-BR.ts`, `src/api/client.ts`, `src/layout/AppLayout.tsx`, `Header.tsx`, `Footer.tsx`, `src/pages/HomePage.tsx`, `DocsPage.tsx`, `NotFoundPage.tsx`, `docs/produto/00-introducao.md`
- Teste: `apps/web/src/layout/Footer.test.tsx`, `apps/web/src/App.test.tsx`

**Interfaces:**

- `pt-BR.ts` exporta `const t = { app: { nome: "GameBug" }, aviso: { treino: "Ambiente de treino para QA: jogos, pagamentos e dados fictícios. Não use dados reais." }, nav: {...}, docs: {...}, erros: { naoEncontrado: "Página não encontrada." } } as const`. Nenhum texto visível fica fora desse arquivo.
- `api/client.ts`: `async function apiFetch<T>(path: string, init?: RequestInit): Promise<T>`, com base relativa `/api`, `credentials: "include"` e `class ApiError extends Error { status: number; problem: ProblemDetails }`. O TanStack Query é configurado no `main.tsx`.
- Base visual: Tailwind CSS + shadcn/ui (Radix), já prevendo os componentes acessíveis das próximas etapas. Nesta etapa, só o necessário para o layout.
- Rotas (React Router):
  - `/`: home provisória, com nome, slogan e "Em construção";
  - `/docs`: renderiza os `.md` de `docs/produto/` usando `import.meta.glob("../../../docs/produto/*.md", { query: "?raw", import: "default", eager: true })` e `react-markdown`, com índice lateral na ordem dos nomes de arquivo;
  - `*`: 404.
- Layout responsivo: abaixo de 768px, o cabeçalho vira menu "hambúrguer". HTML semântico (`header`, `nav`, `main`, `footer`).
- `docs/produto/00-introducao.md` explica o que é a documentação oficial (o comportamento correto, fonte de verdade junto com o `qa_user`) e lista as áreas que serão documentadas em cada etapa.

- [ ] **Passo 1: Criar o app Vite (React + TS) no workspace**, com ESLint (incluindo `react-hooks` e `jsx-a11y`), Tailwind, Vitest com jsdom e Testing Library. No Vite, configurar o proxy de desenvolvimento de `/api` para `http://localhost:3000`.
- [ ] **Passo 2: Escrever os testes que falham**

```tsx
test("rodapé mostra o aviso de treino", () => {
  render(<Footer />);
  expect(screen.getByRole("contentinfo")).toHaveTextContent(
    "Ambiente de treino para QA: jogos, pagamentos e dados fictícios. Não use dados reais.");
});
test("/docs mostra a introdução", ...);             // MemoryRouter em /docs -> heading da introdução
test("rota inexistente mostra 404", ...);            // "Página não encontrada."
test("menu vira hambúrguer no celular", ...);        // viewport < 768 -> botão com nome acessível "Abrir menu"
```

- [ ] **Passo 3: Rodar e ver falhar.** `pnpm --filter web test` → FAIL.
- [ ] **Passo 4: Implementar.**
- [ ] **Passo 5: Rodar e ver passar.** `pnpm --filter web lint`, `typecheck` e `build` também precisam passar sem erros.
- [ ] **Passo 6: Commit.** `feat: layout base do frontend com aviso de treino e página de documentação`

---

### Tarefa 9: Docker Compose e subida do zero

**Arquivos:**

- Criar: `apps/api/Dockerfile`, `apps/web/Dockerfile`, `apps/web/nginx.conf`, `docker-compose.yml`, `.env.example`, `scripts/smoke.sh`

**Interfaces:**

- Serviços:
  - `db`: `postgres:16-alpine`, com volume nomeado e healthcheck `pg_isready`;
  - `api`: build multi-stage com `node:22-alpine`, `pnpm deploy` do pacote e usuário não-root. Ao subir, roda `prisma migrate deploy` e depois `node dist/main.js`. Espera o `db` ficar saudável e tem healthcheck em `/api/health`;
  - `web`: build do Vite servido por `nginx:alpine`. Serve o SPA com fallback para `index.html` e faz proxy de `/api/` para `api:3000`, já com suporte a upgrade de WebSocket (para a Etapa 7).
- Só o `web` expõe porta no host: `${WEB_PORT:-8080}`.
- `.env.example`, com cada variável comentada em pt-BR: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `SECRET_KEY` (valor de exemplo marcado "TROQUE"), `ADMIN_PASSWORD`, `APP_ENV=development`, `BUGS_ENABLED=true`, `CHAOS_BUG_COUNT=5` e `WEB_PORT=8080`.
- `scripts/smoke.sh`:
  - espera até 60 s por `http://localhost:${WEB_PORT:-8080}/api/health` com `"ok"`;
  - confere que `/` responde 200 e contém "GameBug", e que `/api/docs` responde 200;
  - se algo falhar, sai com código diferente de zero.

- [ ] **Passo 1: Escrever os Dockerfiles, o `nginx.conf`, o compose e o `.env.example`.**
- [ ] **Passo 2: Verificar a subida do zero.** `docker compose down -v && cp .env.example .env && docker compose up --build -d && ./scripts/smoke.sh` → "smoke OK".
- [ ] **Passo 3: Verificar a recusa sem segredos.** Remover `SECRET_KEY` do `.env` e rodar `docker compose up api`: o container precisa sair com uma mensagem que cite `SECRET_KEY`. Depois, restaurar o `.env`.
- [ ] **Passo 4: Preencher a seção "Comandos" do `README.md` e do `CLAUDE.md`:** subir, smoke, testes da API (com o banco do compose), testes do web, exportar e conferir o OpenAPI, criar migração.
- [ ] **Passo 5: Commit.** `chore: docker compose com subida do zero e smoke test`

---

### Tarefa 10: GitLab CI

**Arquivos:**

- Criar: `.gitlab-ci.yml`

**Interfaces:**

- Imagem base `node:22-alpine` com `corepack enable`, que vale só dentro do container do CI.
- Estágios `lint` → `test` → `build`, com os jobs:
  - `lint`: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`;
  - `api:test`: serviço `postgres:16-alpine` com `TEST_DATABASE_URL` apontando para ele; roda `pnpm --filter api test` e depois `pnpm --filter api openapi:check`;
  - `web:test`: `pnpm --filter web test` e `pnpm --filter web build`;
  - `build`: build das imagens `api` e `web` (docker-in-docker).
- Cache do store do pnpm. Os jobs de teste só rodam quando muda o app correspondente ou `packages/shared` (`rules: changes`). O `build` sempre roda na branch principal.

- [ ] **Passo 1: Escrever o `.gitlab-ci.yml`.**
- [ ] **Passo 2: Validar.** Se houver acesso ao GitLab, usar o CI Lint do projeto. Se não, rodar localmente cada comando dos jobs: todos precisam passar.
- [ ] **Passo 3: Commit.** `ci: pipeline GitLab com lint, testes, checagem do OpenAPI e build`

---

## Critério de pronto da Etapa 0

- [ ] `docker compose down -v && docker compose up --build` sobe tudo do zero, e o `scripts/smoke.sh` passa.
- [ ] Suítes internas verdes: `pnpm lint`, `pnpm typecheck`, `pnpm test`.
- [ ] `openapi.json` atualizado. O Swagger em `/api/docs` mostra todas as tags, as rotas de "Ferramentas de teste" com exemplos e o `/api/health`.
- [ ] O rodapé mostra o aviso de treino em todas as páginas, e `/docs` mostra a introdução.
- [ ] O `CLAUDE.md` e o `bugs/README.md` têm os avisos de propósito e a regra "só local".
- [ ] Nenhuma rota pública vaza código de bug (teste `no-leak` verde).
- [ ] Nada foi instalado ou configurado fora da pasta do projeto.
- [ ] Demonstração ao Matheus antes de iniciar a Etapa 1.
