# GameBug — Etapa 1 (Autenticação): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar a área de autenticação completa e testável. Inclui:
- login por cookie e por Bearer, renovação com rotação, inatividade, duração máxima e logout no servidor;
- cadastro com confirmação, recuperação de senha e caixa de e-mail simulada;
- relógio do login e relógio da conta;
- o `auth_bug_user` e os 6 bugs de autenticação.

**Arquitetura:**
- Um módulo `auth` na API (senhas, JWT, tokens de renovação, cookies e o guard real) e um módulo `accounts` (contas do cadastro, códigos de e-mail, relógio da conta).
- Um módulo `inbox`, para a caixa simulada.
- Os bugs continuam só em `apps/api/src/bugs/`, consultados por `isActive`.
- No web:
  - um `AuthProvider` sobre o `/api/auth/me`;
  - um cliente HTTP que renova o token sem o usuário perceber;
  - um módulo `presentation/` que lê os tokens opacos e os guarda no `localStorage`.

**Stack:** a mesma da Etapa 0. Entram três dependências na API (`jose@^5` para o JWT, `cookie-parser` e `@types/cookie-parser`) e duas no web (`react-hook-form` e `@hookform/resolvers`). O hash de senha usa `node:crypto` (scrypt), sem dependência nativa.

**Spec:** `docs/superpowers/specs/2026-11-29-etapa-1-autenticacao-design.md`, que é a autoridade. Ele complementa o `docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md`. Leia o primeiro inteiro, e as seções 5.6, 5.7, 6 e 7 do segundo.

## Restrições globais

- Valem todas as restrições globais do plano da Etapa 0 e do `CLAUDE.md`:
  - bugs intencionais, nunca corrigidos;
  - tudo local, nada global;
  - pt-BR;
  - Problem Details, com validação → 422;
  - nenhum código de bug fora do admin;
  - Swagger completo e `openapi.json` conferido;
  - `docker compose up --build` sobe do zero.
- **Sem atribuição do Claude em commit ou PR:** nada de `Co-Authored-By`, nada de "Generated with Claude Code".
- Prazos, com os valores exatos do spec:
  - token de acesso: **15 min** (`ACCESS_TOKEN_MINUTES`);
  - inatividade: **30 min** (`SESSION_IDLE_MINUTES`);
  - duração máxima: **2 h** (`SESSION_MAX_HOURS`);
  - código de confirmação: **24 h**;
  - código de recuperação: **15 min**;
  - limpeza de pendentes e e-mails: **7 dias** em hora real.
- Os prazos de sessão seguem o **relógio do login** (`authNow`). Os prazos de e-mail seguem o **relógio da conta**. As regras de produto seguem o **relógio do produto** (`now`). Ninguém lê `new Date()` para essas regras.
- Senha comum dos usuários pré-cadastrados: `gamebug123` (`TEST_USERS_PASSWORD`).
- Domínio das contas com bugs: `@auth-bug.test`, sem diferenciar maiúsculas de minúsculas.
- Cookies:
  - `gb_access` (path `/api`) e `gb_refresh` (path `/api/auth`);
  - `HttpOnly`, `SameSite=Strict` e `Secure` quando `APP_ENV=production`.
- Mensagens fixas (copie literalmente):
  - 401 de credencial: **"Usuário ou senha inválidos."**
  - 403 de conta pendente: **"Confirme seu e-mail antes de entrar."**
  - 401 de sessão: **"Sessão expirada ou inválida."**
  - 409 do cadastro: **"Este e-mail já está cadastrado."**
  - 202 do esqueci a senha: **"Se o e-mail estiver cadastrado, enviaremos as instruções."**
  - Aviso do site: **"Sua sessão expirou. Entre novamente."**
  - Confirmação concluída: **"Conta confirmada. Entre com seu e-mail e senha."**
- **Migrações:** o Prisma bloqueia `migrate reset` e `migrate dev` chamados por agente. Gere o SQL offline:

  ```
  git show main:apps/api/prisma/schema.prisma > <scratch>/old.prisma
  prisma migrate diff --from-schema-datamodel <scratch>/old.prisma --to-schema-datamodel prisma/schema.prisma --script
  ```

  Grave o resultado em `prisma/migrations/<timestamp>_<nome>/migration.sql`. O banco de teste aplica com `migrate deploy`; ele é tmpfs, então para recriar basta `docker compose --profile test up -d --force-recreate db-test`.

## Foco de revisão

1. **Duas abas renovando ao mesmo tempo** com o mesmo `gb_refresh`: a segunda não pode derrubar a sessão. Por isso existe uma tolerância de 10 s em hora real, em que o token recém-trocado ainda emite um par novo. Passado esse tempo, o reuso revoga a sessão. → teste na Tarefa 8.
2. **Token adulterado**: assinatura de outra chave, `alg: none`, payload editado, lixo no lugar do token ou `sid` de sessão que não existe. Todos → 401 "Sessão expirada ou inválida.", nunca 500. → teste na Tarefa 6.
3. **Bearer e cookie em conflito**: Bearer de uma sessão revogada mais cookie válido de outra → 401, porque o Bearer vence. Bearer malformado (`Bearer`, `Basic x`) → cai para o cookie. → teste na Tarefa 7.
4. **Login com variações**:
   - `QA_USER`, com espaço em volta, ou senha certa de outro usuário → 401 genérico;
   - usuário pré-cadastrado digitado como e-mail → 401;
   - corpo sem `usuario` → 422.

   → teste na Tarefa 7.
5. **Caixa de e-mail com `to=` ausente ou inválido** → 422. `to=` sem mensagens → 200 com lista vazia. Ler `{id}` inexistente ou que não é UUID → 404. → teste na Tarefa 9.

---

## Estrutura de arquivos (novos e alterados)

```
docs/produto/01-autenticacao.md, 02-cadastro-e-recuperacao.md, 03-caixa-de-email.md, 90-guia-de-teste.md
packages/shared/src/auth.ts, inbox.ts            schemas Zod das rotas novas
packages/shared/src/test-tools.ts                + afeta_login, deslocamento_login_segundos, relógio da conta
apps/api/
  prisma/schema.prisma (+ migração auth)
  src/config/env.ts                              + prazos, TEST_USERS_PASSWORD, recusa de "TROQUE"
  src/clock/clock.ts                             + authNow
  src/bugs/catalog.ts, packs.ts, opaque.ts, engine.ts (sem mudança no algoritmo)
  src/bugs/definitions/auth.ts, definitions/index.ts
  src/bugs/active.ts                             isActive, accountBugCodes
  src/users/profiles.ts                          + auth_bug_user
  src/auth/passwords.ts, access-tokens.ts, refresh-tokens.ts, cookies.ts,
          auth.service.ts, auth.controller.ts, auth.module.ts
  src/sessions/current-session.guard.ts          guard real (mesmo nome e arquivo)
  src/sessions/sessions.service.ts               + createForAccount, revoke, markActivity
  src/accounts/accounts.service.ts, email-codes.ts, accounts.module.ts, cleanup.service.ts
  src/inbox/inbox.service.ts, inbox.controller.ts, inbox.module.ts
  src/test-tools/test-tools.controller.ts        afeta_login
  src/test-tools/account-clock.controller.ts
  test/helpers/login.ts                          login de verdade para os e2e
apps/web/src/
  api/client.ts                                  renovação silenciosa
  auth/AuthProvider.tsx, RequireAuth.tsx
  presentation/flags.ts, ids.ts, SessionNotice.tsx
  pages/LoginPage.tsx, RegisterPage.tsx, ConfirmPage.tsx, ForgotPasswordPage.tsx,
        ResetPasswordPage.tsx, InboxPage.tsx, InboxMessagePage.tsx, MySessionPage.tsx
  layout/Header.tsx                              menu do usuário
  i18n/pt-BR.ts                                  textos novos
```

---

### Tarefa 1: Documentação de produto da área (antes do código)

**Arquivos:**
- Criar: `docs/produto/01-autenticacao.md`, `02-cadastro-e-recuperacao.md`, `03-caixa-de-email.md`, `90-guia-de-teste.md`
- Modificar: `apps/web/src/docs/content.ts` (se a lista de páginas for manual), `apps/web/src/pages/DocsPage.test.tsx` (criar, se não existir)

**Interfaces:**
- Produz: os textos e prazos que as tarefas seguintes copiam literalmente. Em caso de divergência, a documentação manda.

- [ ] **Passo 1: Teste que falha.** `DocsPage.test.tsx` → `"o índice lista as páginas da Etapa 1"`. Renderizar `/docs` e esperar links com os títulos "Autenticação", "Cadastro e recuperação de senha", "Caixa de e-mail" e "Guia de teste".
- [ ] **Passo 2: Rodar e ver falhar.** `corepack pnpm --filter web test -- DocsPage`. Esperado: FAIL, porque os links não existem.
- [ ] **Passo 3: Escrever as 4 páginas.** Elas copiam as seções 5.1 a 5.7 do spec, com regras, prazos, mensagens e critérios de aceite no formato "Dado / Quando / Então". Mais três regras:
  - descrevem **só o comportamento correto**, sem citar bug nenhum;
  - o `90-guia-de-teste.md` lista os usuários pré-cadastrados (com `auth_bug_user`), a senha `gamebug123`, o domínio `@auth-bug.test`, a seed, o relógio do produto, o `afeta_login`, o relógio da conta, o reset e a dica `qa+<único>@exemplo.test`;
  - o guia **não** diz quais bugs cada usuário tem.
- [ ] **Passo 4: Rodar e ver passar.** O mesmo comando. Esperado: PASS. Rodar também `corepack pnpm format:check`.
- [ ] **Passo 5: Commit.** `docs: regras de autenticação, cadastro, caixa de e-mail e guia de teste`

### Tarefa 2: Ambiente, prazos e recusa de segredos de exemplo

**Arquivos:**
- Modificar: `apps/api/src/config/env.ts`, `.env.example`, `docker-compose.yml` (repassar as variáveis novas), `apps/api/test/config/env.spec.ts`

**Interfaces:**
- Produz: `Env` com `ACCESS_TOKEN_MINUTES: number` (padrão 15, mín. 1), `SESSION_IDLE_MINUTES: number` (padrão 30, mín. 1), `SESSION_MAX_HOURS: number` (padrão 2, mín. 1) e `TEST_USERS_PASSWORD: string` (padrão `"gamebug123"`, mín. 8).

- [ ] **Passo 1: Testes que falham** em `env.spec.ts`:
  - `"prazos padrão"` → `loadEnv(base)` dá `ACCESS_TOKEN_MINUTES === 15`, `SESSION_IDLE_MINUTES === 30`, `SESSION_MAX_HOURS === 2` e `TEST_USERS_PASSWORD === "gamebug123"`;
  - `"production recusa segredos de exemplo"` → com `APP_ENV: "production"` e `SECRET_KEY` contendo `TROQUE`, lança um erro que cita `SECRET_KEY`; idem para `ADMIN_PASSWORD`;
  - `"development aceita os de exemplo"` → os mesmos valores com `APP_ENV: "development"` não lançam erro.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- env`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Use `superRefine` no `envSchema` para a recusa de `/TROQUE/i` só em production, com as mensagens `"valor de exemplo; troque antes de publicar"`. Atualize o `.env.example`, com comentário por variável, e o `environment` do serviço `api` no compose.
- [ ] **Passo 4: Rodar.** O mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): prazos de sessão configuráveis e recusa de segredos de exemplo em produção`

### Tarefa 3: Catálogo de bugs de autenticação, escopo, pacote e tokens opacos por `presentationId`

**Arquivos:**
- Modificar: `apps/api/src/bugs/catalog.ts`, `packs.ts`, `opaque.ts`, `definitions/index.ts`, `README.md`, `apps/api/src/users/profiles.ts`, `apps/api/src/sessions/sessions.service.ts` (sortear sobre `drawableCodes()`)
- Criar: `apps/api/src/bugs/definitions/auth.ts`, `apps/api/src/bugs/active.ts`
- Teste: `apps/api/test/bugs/catalog.spec.ts`, `opaque.spec.ts`, `auth-definitions.spec.ts` (novo), `test/users/profiles.spec.ts`, `test/sessions/sessions.service.spec.ts`

**Interfaces:**
- Produz:
  - `BugDefinition` ganha `scope: "sessao" | "conta"` e `presentationId?: string`. O `presentationId` é obrigatório quando `frontend: true`, tem 16 hexadecimais e é único. O `register` valida.
  - `BugCatalog.drawableCodes(): string[]`: só os de `scope === "sessao"`, em ordem.
  - `tokenFor(nonce: string, presentationId: string): string`. `frontendTokens` usa o `presentationId` do bug.
  - Em `definitions/auth.ts`, `export const AUTH_BUGS` com os 6 códigos, os textos e as severidades da tabela 6.1 do spec. O `AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO` tem `frontend: true` e `presentationId: "5c1e9a07d3b24f68"`. `AUTH_CODIGO_RESET_EXPIRA_CEDO` e `AUTH_EMAIL_DUPLICADO` têm `scope: "conta"`.
  - `PackName` ganha `"auth"`, e `PACKS.auth` lista os 4 códigos de sessão.
  - `PROFILES.auth_bug_user = profile("auth_bug_user", "fixed", "auth")`.
  - Em `active.ts`:
    - `export type BugCode` (união dos códigos);
    - `isActive(target: { readonly activeBugs: readonly string[] }, code: BugCode): boolean`;
    - `accountBugCodes(email: string, env: Pick<Env, "BUGS_ENABLED">): string[]`, que devolve os 2 códigos de conta se `email.trim().toLowerCase().endsWith("@auth-bug.test")` e `BUGS_ENABLED`; senão, `[]`;
    - `AUTH_BUG_DOMAIN = "@auth-bug.test"`.
  - `SessionsService.create` passa a sortear sobre `catalog.drawableCodes()`.

- [ ] **Passo 1: Testes que falham:**
  - `catalog.spec.ts`:
    - `"frontend sem presentationId é recusado"`;
    - `"presentationId duplicado é recusado"`;
    - `"drawableCodes ignora escopo conta"`.
  - `opaque.spec.ts`:
    - `"token deriva do presentationId, não do código"` → `frontendTokens` contém `tokenFor(nonce, "5c1e9a07d3b24f68")` e **não** contém `tokenFor(nonce, "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO")`.
  - `auth-definitions.spec.ts`:
    - `"6 bugs de autenticação com sintomas da tabela"`;
    - `"PACKS.auth tem os 4 de sessão"`;
    - `"accountBugCodes: Ana@Auth-Bug.test → 2 códigos; ana@exemplo.test → []; BUGS_ENABLED=false → []"`.
  - `profiles.spec.ts`:
    - `"auth_bug_user é fixo com o pacote auth"`.
  - `sessions.service.spec.ts`:
    - `"chaos_user com catálogo real recebe os 4 bugs de sessão"` → com o catálogo padrão e `CHAOS_BUG_COUNT=5`, `activeBugs` = os 4 de sessão, ordenados.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- bugs users sessions.service`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** conforme as Interfaces. O algoritmo de `draw` **não muda**, e os goldens da Etapa 0 continuam passando. Os testes antigos que constroem `BugDefinition` ganham `scope: "sessao"` (e `presentationId` quando `frontend: true`). Atualize o gabarito no `bugs/README.md` com os 6 bugs, o escopo de cada um e o `presentationId`.
- [ ] **Passo 4: Rodar.** O mesmo comando, e depois a suíte toda da API. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): bugs de autenticação, escopo sessão/conta, auth_bug_user e tokens opacos por presentationId`

### Tarefa 4: Esquema do banco da autenticação

**Arquivos:**
- Modificar: `apps/api/prisma/schema.prisma`, `apps/api/test/helpers/db.ts` (o `truncateAll` inclui as tabelas novas)
- Criar: `apps/api/prisma/migrations/20261130000000_auth/migration.sql` (gerada offline, ver Restrições)
- Teste: `apps/api/test/schema.spec.ts` (novo)

**Interfaces:**
- Produz os modelos Prisma:
  - `TestSession` ganha os campos:
    - `accountId String? @db.Uuid`, com relação a `Account`;
    - `authClockOffsetSeconds Int @default(0)`;
    - `lastActivityAt DateTime @db.Timestamptz(3)`, que guarda a hora do **relógio do login**;
    - `revokedAt DateTime?` e `revokeReason String?`; os motivos são `logout`, `inatividade`, `duracao_maxima`, `reuso_renovacao` e `senha_alterada`;
    - `refreshAttempts Int @default(0)`.
  - `Account`:
    - `id` (uuid), `email String @unique` (exatamente como gravado), `name`, `passwordHash`;
    - `status` (`pendente` | `ativa`, como enum Prisma `AccountStatus`);
    - `activeBugs String[]`, o gabarito da conta (os bugs de escopo conta);
    - `clockOffsetSeconds Int @default(0)`;
    - `createdAt`, `confirmedAt DateTime?`.
  - `RefreshToken`:
    - `id`, `sessionId` (cascade), `tokenHash String @unique` (sha256 hex);
    - `createdAt`, `usedAt DateTime?`, `replacedById String?`. Os tempos são hora real, porque a tolerância de 10 s é em hora real.
  - `EmailCode`:
    - `id`, `accountId` (cascade), `kind` (`confirmacao` | `recuperacao`);
    - `code String`, com 6 dígitos;
    - `linkToken String @unique`, com 32 bytes em base64url;
    - `expiresAt`, que segue o relógio da conta;
    - `usedAt DateTime?`, `invalidatedAt DateTime?`, `createdAt`.
  - `InboxMessage`:
    - `id` (uuid);
    - `to String`, guardado como foi endereçado, com `@@index([to])`, mais uma coluna `toLower String` com índice para a busca sem diferenciar maiúsculas;
    - `subject`, `bodyText`, `bodyHtml`, `links String[]`, `code String?`;
    - `sentAt`, no relógio da conta; `readAt DateTime?`; `createdAt`, em hora real, para a limpeza.
- A migração mantém o CHECK da Etapa 0. Ela adiciona `CHECK (auth_clock_offset_seconds >= 0)` e `CHECK (clock_offset_seconds >= 0)` em `accounts`. Para as sessões que já existem, `last_activity_at` recebe `DEFAULT now()`.

- [ ] **Passo 1: Teste que falha.** `schema.spec.ts` → `"tabelas da autenticação existem"`. Uma consulta a `information_schema.tables` espera `accounts`, `refresh_tokens`, `email_codes` e `inbox_messages`. Uma consulta a `information_schema.columns` espera `auth_clock_offset_seconds` em `test_sessions`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- schema`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** o schema, gerar a migração offline, rodar `prisma generate` e recriar o db-test.
- [ ] **Passo 4: Rodar a suíte toda da API.** Esperado: PASS. O `globalSetup` aplica a migração.
- [ ] **Passo 5: Commit.** `feat(api): esquema de contas, tokens de renovação, códigos de e-mail e caixa simulada`

### Tarefa 5: Relógio do login (`authNow`) e `afeta_login`

**Arquivos:**
- Modificar: `apps/api/src/clock/clock.ts`, `packages/shared/src/test-tools.ts`, `apps/api/src/test-tools/test-tools.controller.ts`, `apps/api/src/sessions/sessions.service.ts`
- Teste: `apps/api/test/clock/clock.spec.ts`, `apps/api/test/test-tools.e2e.spec.ts`

**Interfaces:**
- Consome: o `advanceClock(sessionId, seconds)` atômico da Etapa 0.
- Produz:
  - `authNow(state: { readonly authClockOffsetSeconds: number }, realNow?: Date): Date`;
  - `clockAdvanceSchema` ganha `afeta_login: z.boolean().optional()`;
  - `clockStateSchema` ganha `deslocamento_login_segundos: z.number().int()`;
  - `SessionsService.advanceClock(sessionId, seconds, affectsLogin: boolean)`, que soma em `clockOffsetSeconds` e, se `affectsLogin`, também em `authClockOffsetSeconds`. É um único UPDATE, e o limite de 3650 dias vale para os dois.
  - O `POST /api/test/clock/reset` zera **só** `clockOffsetSeconds`.

- [ ] **Passo 1: Testes que falham:**
  - `clock.spec.ts`:
    - `"authNow soma o deslocamento do login"`.
  - `test-tools.e2e.spec.ts`:
    - `"avanço sem afeta_login não mexe no login"` → `{dias: 8}` dá `deslocamento_segundos === 691200` e `deslocamento_login_segundos === 0`;
    - `"avanço com afeta_login move os dois"` → `{minutos: 31, afeta_login: true}` dá os dois iguais a `1860`;
    - `"reset volta só o produto"` → depois do avanço anterior e do reset, `deslocamento_segundos === 0` e `deslocamento_login_segundos === 1860`;
    - `"afeta_login não booleano → 422"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- clock test-tools`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** conforme as Interfaces e atualizar a descrição e os exemplos do Swagger dessas rotas.
- [ ] **Passo 4: Rodar.** O mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): relógio do login separado do relógio do produto`

### Tarefa 6: Senhas, token de acesso e tokens de renovação

**Arquivos:**
- Criar: `apps/api/src/auth/passwords.ts`, `access-tokens.ts`, `refresh-tokens.ts`, `auth.module.ts`
- Modificar: `apps/api/package.json` (`jose@^5`)
- Teste: `apps/api/test/auth/passwords.spec.ts`, `access-tokens.spec.ts`, `refresh-tokens.spec.ts`

**Interfaces:**
- Produz:
  - `hashPassword(plain: string): Promise<string>`, com scrypt (N=16384, r=8, p=1, sal de 16 bytes) no formato `scrypt$16384$8$1$<salB64>$<hashB64>`.
  - `verifyPassword(plain: string, stored: string): Promise<boolean>`, que usa `timingSafeEqual` e devolve `false` (sem lançar erro) se o formato for inválido.
  - `AccessTokenService` (injetável):
    - `sign(session: TestSession): Promise<{ token: string; expiresAt: Date }>` gera um HS256 com a `SECRET_KEY`, com `sub` = username ou e-mail, `sid` = session.id, `iat` = `authNow(session)` e `exp` = `iat` + `ACCESS_TOKEN_MINUTES`;
    - `verify(token: string): Promise<{ sid: string; sub: string; exp: number } | null>` confere só a assinatura e `alg === "HS256"`, chamando `jwtVerify(..., { algorithms: ["HS256"], currentDate: new Date(0) })`; qualquer erro devolve `null`. Quem compara o `exp` com o `authNow(session)` é o guard (Tarefa 7).
  - `RefreshTokenService`:
    - `issue(sessionId: string): Promise<string>` devolve o token cru, com 32 bytes em base64url, e grava só o sha256;
    - `rotate(raw: string, realNow?: Date): Promise<RotateResult>`, em que `RotateResult` é:
      - `{ kind: "ok"; sessionId; newRaw }`;
      - `{ kind: "reuse"; sessionId }`;
      - `{ kind: "invalid" }`.
    - O `rotate` marca `usedAt` e `replacedById`. Um token já usado há **10 s ou menos** em hora real ainda devolve `ok`, com um par novo (tolerância para abas paralelas). Depois disso, devolve `reuse`.
    - `revokeAll(sessionId: string): Promise<void>`.

- [ ] **Passo 1: Testes que falham:**
  - `passwords.spec.ts`:
    - `"hash e verificação"`;
    - `"senha errada → false"`;
    - `"formato inválido → false"`;
    - `"hashes diferentes para a mesma senha"`.
  - `access-tokens.spec.ts`, para o Foco 2:
    - `"exp = iat + 15 min no relógio do login"` → `authClockOffsetSeconds=3600` faz o `iat` ser real + 1 h;
    - `"token de outra chave → null"`;
    - `"alg none → null"`;
    - `"payload editado → null"`;
    - `"lixo → null"`.
  - `refresh-tokens.spec.ts`, com banco:
    - `"rotate ok troca o token"`;
    - `"reuso dentro de 10 s → ok"`;
    - `"reuso após 10 s → reuse"` → usa `realNow` + 11 s;
    - `"token desconhecido → invalid"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- auth/`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** conforme as Interfaces.
- [ ] **Passo 4: Rodar.** O mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): hash de senha, JWT de acesso e tokens de renovação com rotação`

### Tarefa 7: Login, guard real, `/me`, logout e os bugs de logout e inatividade

**Arquivos:**
- Criar: `apps/api/src/auth/cookies.ts`, `auth.service.ts`, `auth.controller.ts`, `apps/api/test/helpers/login.ts`, `packages/shared/src/auth.ts`
- Modificar:
  - `apps/api/src/sessions/current-session.guard.ts`
  - `apps/api/src/sessions/sessions.service.ts`
  - `apps/api/src/configure-app.ts`: `cookie-parser`; e o `addBearerAuth` do Swagger, se ainda não estiver configurado
  - `apps/api/src/app.module.ts`
  - `apps/api/src/sessions/touch-session.interceptor.ts`: remover; a atividade passa a ser marcada pelo guard
- Teste: `apps/api/test/auth/login.e2e.spec.ts`, `me-logout.e2e.spec.ts`, `guard.e2e.spec.ts`, `auth-bugs-session.e2e.spec.ts`

**Interfaces:**
- Consome: Tarefas 3, 5 e 6.
- Produz:
  - Em `shared/auth.ts`:
    - `loginRequestSchema = { usuario: string 1..254, senha: string 1..128, seed?: seedSchema }`;
    - `loginResponseSchema = { access_token, token_type: "Bearer", expira_em: ISO }`;
    - `meResponseSchema = { usuario: { login, nome, tipo: "pre_cadastrado" | "conta" }, sessao: { id, inicio, expira_em, agora, seed: string | null } }`. O `nome` dos pré-cadastrados é o próprio username, e `expira_em` = `inicio` + `SESSION_MAX_HOURS`.
  - `POST /api/auth/login`:
    - 200 com o corpo acima e os cookies `gb_access` e `gb_refresh`;
    - 401, 403 e 422 conforme as Restrições.
    - Para os pré-cadastrados, a comparação é exata com a chave de `PROFILES` e a `TEST_USERS_PASSWORD`. Com `@` no `usuario`, a busca vai em `Account`.
  - `GET /api/auth/me`: 200, ou 401.
  - `POST /api/auth/logout`: 204, idempotente; revoga a sessão (`logout`) e os tokens de renovação, e limpa os cookies.
  - `SessionsService`:
    - `createForAccount(account: Account): Promise<TestSession>`, com `activeBugs` = `PACKS.auth` quando `account.activeBugs` não está vazio, ou seja, numa conta `@auth-bug.test`; senão, `[]`;
    - `revoke(sessionId, reason)`;
    - `markActivity(session)`, que grava `lastActivityAt = authNow(session)`.
  - O `create` grava `lastActivityAt`.
  - `CurrentSessionGuard`, nesta ordem:
    1. pega o Bearer (`Authorization: Bearer <token>` bem formado) ou, se não houver, o cookie `gb_access`;
    2. `verify`;
    3. carrega a sessão;
    4. recusa se ela foi revogada, ou se `exp * 1000 <= authNow(session)`;
    5. recusa e revoga se passou da duração máxima, ou seja, `authNow - startedAt > SESSION_MAX_HOURS` (`duracao_maxima`);
    6. recusa e revoga por inatividade, `authNow - lastActivityAt > SESSION_IDLE_MINUTES`, **a não ser que** `isActive(session, "AUTH_INATIVIDADE_IGNORADA")`;
    7. chama `markActivity` e coloca a sessão em `request.session`.
  - Toda recusa responde 401 "Sessão expirada ou inválida.".
  - Com `isActive(session, "AUTH_LOGOUT_NAO_REVOGA")`, o logout só limpa os cookies e responde 204.
  - `test/helpers/login.ts`: `login(server, usuario, opts?): Promise<{ accessToken: string; cookies: string[]; sessionId: string }>`.

- [ ] **Passo 1: Testes que falham:**
  - `login.e2e.spec.ts`:
    - `"qa_user entra: 200, cookies HttpOnly SameSite=Strict, sessão sem bugs"`;
    - `"auth_bug_user entra com o pacote auth"` → confere no banco;
    - `"chaos_user com seed grava a seed"`;
    - Foco 4: `QA_USER`, `" qa_user "`, a senha de outro usuário e `"qa_user@x.test"` dão 401 com a mensagem exata; o corpo `{}` dá 422;
    - `"conta pendente → 403"`, criando a `Account` direto pelo Prisma.
  - `me-logout.e2e.spec.ts`:
    - `"me por Bearer e por cookie"`;
    - `"me não traz bugs"` → nenhuma chave `activeBugs` nem código de bug no JSON;
    - `"logout revoga: Bearer antigo → 401 e refresh antigo → 401"`;
    - `"logout sem sessão → 204"`.
  - `guard.e2e.spec.ts`, para o Foco 2 e o Foco 3:
    - `"Bearer de sessão revogada + cookie válido → 401"`;
    - `"Authorization: Basic x cai para o cookie"`;
    - `"token expirado pelo relógio do login"` → `{minutos: 16, afeta_login: true}` e depois a chamada com o token antigo dá 401;
    - `"inatividade derruba"` → `{minutos: 31, afeta_login: true}` e a chamada seguinte dá 401, com `revokeReason = inatividade`;
    - `"duração máxima derruba"` → avanços de 25 min com `afeta_login`, em sequência, mantendo a atividade, até passar de 2 h;
    - `"avançar 8 dias sem afeta_login mantém logado"`;
    - `"sid inexistente → 401"`.
  - `auth-bugs-session.e2e.spec.ts`:
    - `AUTH_LOGOUT_NAO_REVOGA` ligado, pelo `auth_bug_user`: depois do logout, o Bearer antigo dá 200. Desligado, pelo `qa_user`: dá 401.
    - `AUTH_INATIVIDADE_IGNORADA` ligado: `{minutos: 31, afeta_login: true}` e a chamada seguinte dá 200. Desligado: dá 401.
    - Com `BUGS_ENABLED=false`, o `auth_bug_user` se comporta como o `qa_user`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- auth/ guard`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** conforme as Interfaces. Os e2e da Etapa 0 que usam o `fakeSessionGuard` continuam valendo. O `no-leak.e2e.spec.ts` passa a logar de verdade, com o `auth_bug_user`, e percorre também as rotas novas. Swagger:
  - tag "Autenticação", com exemplos de 200, 401, 403 e 422;
  - `@ApiBearerAuth("bearer")` nas rotas protegidas;
  - a descrição do login explica o cookie e o "Authorize".
- [ ] **Passo 4: Rodar a suíte toda da API.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): login por cookie e Bearer, guard com inatividade e duração máxima, me e logout`

### Tarefa 8: Renovação com rotação, detecção de reuso e o bug da renovação instável

**Arquivos:**
- Modificar: `apps/api/src/auth/auth.controller.ts`, `auth.service.ts`
- Teste: `apps/api/test/auth/refresh.e2e.spec.ts`

**Interfaces:**
- Consome: `RefreshTokenService.rotate` e `AccessTokenService.sign`.
- Produz: `POST /api/auth/refresh`, que lê o cookie `gb_refresh` e trata cada caso assim:
  - **antes de tudo:** incrementa `refreshAttempts`, com um UPDATE atômico que devolve o valor novo;
  - **bug ligado e tentativa múltipla de 3:** se `isActive(session, "AUTH_RENOVACAO_INSTAVEL")` e `refreshAttempts % 3 === 0`, responde 401 **sem** rotacionar;
  - **`ok`:** devolve 200 com o corpo do login e os cookies novos;
  - **`reuse`:** revoga a sessão (`reuso_renovacao`) e responde 401;
  - **`invalid` ou sessão revogada:** responde 401.
- A renovação não chama `markActivity`.

- [ ] **Passo 1: Testes que falham:**
  - `"refresh troca o par e o novo access funciona"`;
  - `"refresh não conta como atividade"` → `{minutos: 20, afeta_login: true}`, refresh, mais `{minutos: 11, afeta_login: true}`; o `/me` dá 401 por inatividade;
  - `"reuso após 10 s derruba a sessão"`;
  - **Foco 1:** `"duas renovações simultâneas com o mesmo cookie: as duas 200 e a sessão segue viva"`;
  - `"sem cookie → 401"`;
  - `AUTH_RENOVACAO_INSTAVEL` ligado, pelo `auth_bug_user`: as tentativas 1 e 2 dão 200 e a 3 dá 401; repetir a 3ª tentativa com o mesmo cookie (agora a 4ª) dá 200;
  - desligado, pelo `qa_user`: 6 renovações seguidas dão 200.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- refresh`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** No Swagger, documentar 200 e 401.
- [ ] **Passo 4: Rodar.** O mesmo comando. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): renovação com rotação, tolerância entre abas e detecção de reuso`

### Tarefa 9: Cadastro, confirmação, caixa de e-mail, relógio da conta e o bug do e-mail duplicado

**Arquivos:**
- Criar:
  - `apps/api/src/accounts/accounts.service.ts`, `email-codes.ts`, `accounts.module.ts`, `cleanup.service.ts`
  - `apps/api/src/inbox/inbox.service.ts`, `inbox.controller.ts`, `inbox.module.ts`
  - `apps/api/src/test-tools/account-clock.controller.ts`
  - `packages/shared/src/inbox.ts`
- Modificar: `packages/shared/src/auth.ts`, `test-tools.ts`, `apps/api/src/auth/auth.controller.ts`
- Teste: `apps/api/test/accounts/register-confirm.e2e.spec.ts`, `inbox.e2e.spec.ts`, `account-clock.e2e.spec.ts`, `cleanup.spec.ts`, `email-duplicado.e2e.spec.ts`

**Interfaces:**
- Produz:
  - Schemas compartilhados:
    - `registerRequestSchema = { nome 2..60, email (formato, até 254), senha 8..64 com /[A-Za-z]/ e /\d/ }`;
    - `confirmRequestSchema = { email, codigo: /^\d{6}$/ } | { token }`;
    - `resendRequestSchema = { email }`;
    - `inboxMessageSchema = { id, para, assunto, corpo_texto, corpo_html, links: string[], codigo: string | null, enviado_em, lido: boolean }`;
    - `accountClockStateSchema = { email, agora, deslocamento_segundos }`.
  - `AccountsService`:
    - `normalizeEmail(email)` faz `trim().toLowerCase()`;
    - `register(input)`:
      - normaliza o e-mail, **a não ser que** o e-mail informado esteja no domínio `@auth-bug.test` e `AUTH_EMAIL_DUPLICADO` esteja entre os `accountBugCodes` dele; nesse caso o e-mail é gravado como veio;
      - responde 409 se já existir;
      - grava `activeBugs = accountBugCodes(email)`;
      - cria o código de `confirmacao` (24 h no relógio da conta) e envia o e-mail "Confirme seu cadastro no GameBug";
    - `findForLogin(email)` busca pelo e-mail exato primeiro e, se não achar, pelo normalizado. A mesma busca vale para confirmar, recuperar e para o relógio da conta;
    - `confirm(input)`;
    - `resend(email)`, que invalida o código anterior e envia "Seu novo código de confirmação".
  - `EmailCodes`:
    - `create(account, kind, minutes): Promise<{ code, linkToken }>`, com `randomInt` de 6 dígitos e invalidando o código anterior do mesmo tipo;
    - `consume(account | linkToken, kind, code?)`, que lança 422 "Código inválido ou expirado." para código errado, usado, invalidado ou com `expiresAt <= accountNow`.
  - `accountNow(account)` = `now({ clockOffsetSeconds: account.clockOffsetSeconds })`.
  - `InboxService`:
    - `send(to, subject, bodyText, bodyHtml, links, code, sentAt)`;
    - `list(to)` busca por `toLower`, do mais novo para o mais antigo;
    - `get(id)`, `markRead(id)`, `clear(to)`.
  - Rotas:
    - `POST /api/auth/register`: 201 `{ email, status: "pendente" }`;
    - `POST /api/auth/confirm`: 200 `{ email, status: "ativa" }`;
    - `POST /api/auth/confirm/resend`: 202;
    - `GET /api/inbox?to=`, `GET /api/inbox/{id}`, `POST /api/inbox/{id}/read` (204) e `DELETE /api/inbox?to=` (204);
    - `GET /api/test/account-clock?email=`, `POST /api/test/account-clock/advance` e `POST /api/test/account-clock/reset`, com as mesmas regras e mensagens do relógio da sessão; e-mail sem conta → 404 "Conta não encontrada.".
  - Os links dos e-mails são `${origem}/confirmar?token=…`, com a origem vinda do header `Origin` ou `Host` da requisição; o padrão é `http://localhost:8080`.
  - `CleanupService`:
    - `run(realNow?)` apaga contas `pendente` com `createdAt` de mais de 7 dias e `InboxMessage` com `createdAt` de mais de 7 dias;
    - roda no `onModuleInit` e a cada 1 h, com `setInterval(...).unref()`; não roda em `APP_ENV=test`.

- [ ] **Passo 1: Testes que falham:**
  - `register-confirm.e2e.spec.ts`:
    - `"cadastro → e-mail com código de 6 dígitos e link → confirmar por código → login 200"`;
    - `"confirmar por link"`;
    - `"código errado → 422"`;
    - `"código expirado: avançar relógio da conta 24 h e 1 min → 422"`;
    - `"reenviar invalida o anterior"`;
    - `"e-mail duplicado → 409"`;
    - `" Ana@Exemplo.test " vira "ana@exemplo.test"` → login com `ANA@exemplo.test` dá 200;
    - validações → 422, com `errors` por campo (senha sem número, nome com 1 letra, e-mail inválido);
    - `"conta comum loga sem bugs"`;
    - `"conta @auth-bug.test loga com o pacote auth"`.
  - `inbox.e2e.spec.ts`:
    - Foco 5: `to=` ausente dá 422, `to=nao-e-email` dá 422, `to=` sem mensagens dá 200 com `[]`, um `id` inexistente dá 404 e um `id` que não é UUID dá 404;
    - `"busca sem diferenciar maiúsculas"`;
    - `"marcar como lida"`;
    - `"limpar"`.
  - `account-clock.e2e.spec.ts`:
    - `"consultar, avançar, reset e 404 sem conta"`;
    - `"avanço inválido → 422"`.
  - `cleanup.spec.ts`:
    - `"pendente com 8 dias some; ativa com 8 dias fica; pendente com 6 dias fica"`.
  - `email-duplicado.e2e.spec.ts`:
    - ligado: `Ana@auth-bug.test` e `ana@auth-bug.test` dão as duas 201; `GET /api/inbox?to=ana@auth-bug.test` lista 2 e-mails de confirmação;
    - desligado: `Ana@exemplo.test` e `ana@exemplo.test` dão 201 e 409;
    - com `BUGS_ENABLED=false`: `Ana@auth-bug.test` e `ana@auth-bug.test` dão 201 e 409.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- accounts inbox account-clock`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
  - Os textos dos e-mails seguem o `03-caixa-de-email.md`.
  - Swagger nas tags "Autenticação", "Caixa de e-mail" e "Ferramentas de teste", com exemplos.
  - Nenhuma rota devolve `activeBugs` da conta.
- [ ] **Passo 4: Rodar a suíte toda da API.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): cadastro com confirmação, caixa de e-mail simulada e relógio da conta`

### Tarefa 10: Recuperação de senha e o bug do código que expira cedo

**Arquivos:**
- Modificar: `apps/api/src/accounts/accounts.service.ts`, `apps/api/src/auth/auth.controller.ts`, `packages/shared/src/auth.ts`
- Teste: `apps/api/test/accounts/password-reset.e2e.spec.ts`

**Interfaces:**
- Produz:
  - `forgotRequestSchema = { email }`;
  - `resetRequestSchema = { email, codigo, nova_senha } | { token, nova_senha }`;
  - `POST /api/auth/password/forgot`: 202 com a mensagem fixa, sempre. Só envia "Redefinição de senha" para uma conta `ativa`, com o código válido por `isActive(account, "AUTH_CODIGO_RESET_EXPIRA_CEDO") ? 5 : 15` minutos no relógio da conta. O texto do e-mail sempre diz 15 minutos.
  - `POST /api/auth/password/reset`: 200 `{ email }`. Troca o hash, revoga todas as sessões da conta (`senha_alterada`) e os tokens de renovação, e envia "Sua senha foi alterada".

- [ ] **Passo 1: Testes que falham:**
  - `"forgot de e-mail inexistente → 202 com a mesma mensagem, nenhum e-mail"`;
  - `"forgot de conta pendente → 202, nenhum e-mail"`;
  - `"fluxo completo por código: login antigo falha, novo funciona, sessão aberta antes cai"`;
  - `"por link"`;
  - `"novo pedido invalida o anterior"`;
  - `"nova senha fraca → 422"`;
  - desligado, numa conta comum: avançar o relógio da conta 14 min e trocar a senha dá 200; com 15 min e 1 s, dá 422;
  - ligado, numa conta `@auth-bug.test`: avançar 6 min e trocar a senha dá 422; o corpo do e-mail contém `"15 minutos"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- password-reset`. Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com o Swagger dessas rotas.
- [ ] **Passo 4: Rodar a suíte toda da API.** Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(api): recuperação de senha pela caixa de e-mail`

### Tarefa 11: Frontend: sessão, renovação silenciosa, login, menu, "Minha sessão" e o bug do aviso

**Arquivos:**
- Criar:
  - `apps/web/src/auth/AuthProvider.tsx`, `RequireAuth.tsx`
  - `apps/web/src/presentation/flags.ts`, `ids.ts`, `SessionNotice.tsx`
  - `apps/web/src/pages/LoginPage.tsx`, `MySessionPage.tsx`
- Modificar: `apps/web/src/api/client.ts`, `App.tsx`, `layout/Header.tsx`, `i18n/pt-BR.ts`, `apps/web/package.json` (`react-hook-form`, `@hookform/resolvers`)
- Teste: `apps/web/src/api/client.test.ts`, `presentation/flags.test.ts`, `pages/LoginPage.test.tsx`, `presentation/SessionNotice.test.tsx`, `layout/Header.test.tsx`

**Interfaces:**
- Consome: as rotas das Tarefas 5, 7 e 8, e `GET /api/session/flags`.
- Produz:
  - `apiFetch`:
    - num 401 de uma rota que **não** é `/auth/*`, chama `POST /api/auth/refresh` uma única vez; renovações simultâneas compartilham a mesma promessa;
    - se a renovação der certo, repete a requisição;
    - se falhar, dispara `window.dispatchEvent(new Event("gb:sessao-expirada"))` e relança o 401.
  - `flags.ts`:
    - `saveFlags(f: { nonce: string; tokens: string[] })`, `loadFlags()` e `clearFlags()`, na chave `gb_apresentacao` do `localStorage`;
    - `hasVariant(presentationId: string): Promise<boolean>`, que faz `sha256(nonce:id)` com o `crypto.subtle`, pega os primeiros 16 hexadecimais e procura entre os tokens.
  - `ids.ts`: `export const NOTICE_PLAIN = "5c1e9a07d3b24f68"`. O nome é neutro, sem código nem sintoma.
  - `AuthProvider` / `useAuth()`:
    - devolve `{ status: "carregando" | "logado" | "anonimo", me, login(usuario, senha, seed?), logout() }`;
    - o `login` chama `/auth/login`, depois `/session/flags` e `saveFlags`;
    - o `logout` chama `/auth/logout`, depois `clearFlags` e vai para `/login`;
    - no evento `gb:sessao-expirada`, navega para `/login?expirou=1` **sem** limpar as flags.
  - `SessionNotice`: em `/login?expirou=1`, mostra "Sua sessão expirou. Entre novamente." num `role="alert"`. Se `hasVariant(NOTICE_PLAIN)`, mostra o mesmo texto num `<p>` sem role.
  - `LoginPage` (com `data-testid`):
    - os campos "Usuário ou e-mail" e "Senha";
    - "Opções de teste" (`<details>`) com o campo "Seed (só chaos_user)";
    - os botões "Entrar", "Esqueci minha senha" e "Criar conta";
    - um bloco com os usuários de teste e a senha `gamebug123`;
    - mostra o erro da API num `role="alert"`;
    - depois do login, vai para o `?volta=` ou para `/`.
  - `Header` (com `data-testid`): quando logado, um menu com o `me.usuario.nome`, "Minha sessão" e "Sair"; senão, "Entrar".
  - `MySessionPage` (sem `data-testid`), em `/minha-sessao` com `RequireAuth`:
    - mostra login, sessão, início, expiração e a hora do relógio do produto;
    - tem o botão "Resetar dados de teste" (`POST /api/test/reset`).
  - `RequireAuth`: anônimo vai para `/login?volta=<rota>`.

- [ ] **Passo 1: Testes que falham**, com `fetch` mockado:
  - `client.test.ts`:
    - `"401 → refresh → repete e devolve o dado"`;
    - `"duas chamadas 401 simultâneas → um refresh só"`;
    - `"refresh falha → evento gb:sessao-expirada e ApiError 401"`;
    - `"401 de /auth/login não tenta refresh"`.
  - `flags.test.ts`:
    - `"hasVariant true quando o token de sha256(nonce:id) está na lista; false sem flags"`;
    - `"o localStorage não contém o id nem texto descritivo"`.
  - `SessionNotice.test.tsx`:
    - `"sem variante: role=alert com o texto exato"`;
    - `"com variante: mesmo texto, sem role=alert"`.
  - `LoginPage.test.tsx`:
    - `"mostra usuários de teste e senha"`;
    - `"erro 401 aparece em role=alert"`;
    - `"envia seed quando preenchida"`;
    - `"sucesso navega para ?volta="`.
  - `Header.test.tsx`:
    - `"logado mostra o nome e Sair"`;
    - `"anônimo mostra Entrar"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Os textos ficam em `pt-BR.ts`, e os formulários usam React Hook Form com os schemas de `@gamebug/shared`.
- [ ] **Passo 4: Rodar** `corepack pnpm --filter web test`, `lint`, `typecheck` e `build`. Esperado: PASS, sem erros.
- [ ] **Passo 5: Commit.** `feat(web): login, renovação silenciosa, menu do usuário e minha sessão`

### Tarefa 12: Frontend: cadastro, confirmação, recuperação de senha e caixa de e-mail

**Arquivos:**
- Criar: `apps/web/src/pages/RegisterPage.tsx`, `ConfirmPage.tsx`, `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`, `InboxPage.tsx`, `InboxMessagePage.tsx`, mais um teste `*.test.tsx` para cada
- Modificar: `apps/web/src/App.tsx`, `i18n/pt-BR.ts`

**Interfaces:**
- Consome: as rotas das Tarefas 9 e 10.
- Produz:
  - `/cadastro` (com `data-testid`):
    - os campos nome, e-mail, senha e confirmação de senha;
    - os erros por campo vêm do 422 (`errors[].campo`);
    - o 409 aparece em `role="alert"`;
    - o sucesso vai para `/confirmar?email=`.
  - `/confirmar`:
    - o campo do código de 6 dígitos e o botão "Reenviar código";
    - com `?token=`, confirma sozinha;
    - o sucesso vai para `/login` com "Conta confirmada. Entre com seu e-mail e senha.", em `role="status"`.
  - `/esqueci-senha`: mostra a mensagem fixa do 202.
  - `/redefinir-senha`: o código mais a nova senha, ou o `?token=` mais a nova senha.
  - `/inbox`:
    - o campo do destinatário e uma tabela com remetente, assunto, data e um indicador de não lida;
    - cada linha é um link para `/inbox/:id`, que mostra o assunto, o corpo HTML (renderizado com escape) e os links clicáveis;
    - abrir marca a mensagem como lida.
  - As páginas sem `data-testid` usam labels, roles e textos acessíveis.
  - `apps/web/src/pages/locator-policy.ts` exporta `LOCATOR_POLICY: Record<string, "com_testid" | "sem_nada">`, com a tabela 5.7 do spec. É o registro interno exigido pela seção 5.5 do design geral, e não aparece na `/docs`. Um teste garante que as telas `"sem_nada"` não renderizam nenhum `data-testid`.

- [ ] **Passo 1: Testes que falham:**
  - `RegisterPage`:
    - `"422 mostra erro no campo"`;
    - `"409 em role=alert"`;
    - `"sucesso vai para /confirmar"`.
  - `ConfirmPage`:
    - `"?token confirma sozinha e vai ao login"`;
    - `"código errado mostra o 422"`.
  - `ForgotPasswordPage`:
    - `"mostra a mensagem fixa"`.
  - `ResetPasswordPage`:
    - `"senha fraca → erro no campo"`.
  - `InboxPage`:
    - `"lista mensagens do destinatário"`;
    - `"abre e mostra o código e os links"`;
    - `"lista vazia mostra Nenhum e-mail"`.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter web test`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar** `corepack pnpm --filter web test`, `lint`, `typecheck` e `build`. Esperado: PASS.
- [ ] **Passo 5: Commit.** `feat(web): cadastro, confirmação, recuperação de senha e caixa de e-mail`

### Tarefa 13: Fechamento: OpenAPI, vazamento no bundle, smoke com login e docs

**Arquivos:**
- Modificar: `apps/api/openapi.json` (pelo export), `scripts/smoke.sh`, `README.md`, `CLAUDE.md` (seção Comandos, se algo mudar), `apps/api/test/openapi-meta.e2e.spec.ts`
- Criar: `apps/web/scripts/check-bundle.mjs`, ligado ao script `"check:bundle"` do `apps/web/package.json` e ao CI

**Interfaces:**
- Produz:
  - O `check:bundle` lê `apps/web/dist/**/*.js` e falha se encontrar algum código de bug (`/AUTH_[A-Z_]+/`) ou algum sintoma do catálogo. Ele lê os sintomas de `apps/api/src/bugs/definitions/*.ts` com uma regex sobre `symptom: "…"`.
  - O smoke, depois do health: `POST /api/auth/login` do `qa_user` dá 200 com `access_token`, e `GET /api/auth/me` com o Bearer dá 200.

- [ ] **Passo 1: Testes que falham:**
  - `openapi-meta.e2e.spec.ts` → `"rotas da Etapa 1 documentadas"`: todos os paths das seções 5.2 a 5.6 do spec estão no documento, com descrição e exemplos, e as protegidas têm `security`;
  - rodar `node apps/web/scripts/check-bundle.mjs` contra um `dist` de teste que contenha `AUTH_LOGOUT_NAO_REVOGA` → exit 1.
- [ ] **Passo 2: Rodar.** `corepack pnpm --filter api test -- openapi-meta`. Esperado: FAIL até o export.
- [ ] **Passo 3: Implementar.**
  - `corepack pnpm --filter api openapi:export`;
  - o script do bundle e a etapa no `.gitlab-ci.yml`;
  - o smoke;
  - o README, com a seção "Usuários de teste" apontando para `/docs/90-guia-de-teste`.
- [ ] **Passo 4: Verificação completa:**
  - `corepack pnpm test`, `lint`, `typecheck`, `format:check` e `--filter api openapi:check`: tudo verde;
  - `corepack pnpm --filter web build && corepack pnpm --filter web check:bundle`: exit 0;
  - `docker compose up --build -d && ./scripts/smoke.sh`: "smoke OK".
  - No navegador, em `http://127.0.0.1:8080`, fazer o fluxo completo:
    1. login do `qa_user`, "Minha sessão" e sair;
    2. cadastro de `qa+demo@exemplo.test`, e-mail na `/inbox`, confirmação e login;
    3. esqueci a senha, código e nova senha.

    Sem erros no console.
- [ ] **Passo 5: Commit.** `chore: openapi, checagem do bundle e smoke com login`
