# GameBug — Etapa 9 (Pronto para portfólio): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** deixar o GameBug pronto para publicar. A etapa entrega:
- proteções: limpeza de sessões, limite por IP e IP real atrás do proxy;
- modo publicação com HTTPS (Caddy), testável localmente;
- `docs/deploy.md`;
- guia revisado;
- menu novo (opção A);
- polimento.

**Arquitetura:**
- API: três variáveis novas no `env.ts`:
  - `TRUST_PROXY_HOPS` → `app.set("trust proxy", n)` no `configureApp`;
  - `RATE_LIMIT_PER_MINUTE` e `RATE_LIMIT_LOGIN_PER_MINUTE` → `@nestjs/throttler` com dois limites nomeados e uma guarda global própria que responde 429 em Problem Details.
- A limpeza de sessões entra no `CleanupService` existente.
- Publicação: `docker-compose.prod.yml` (override) + `deploy/Caddyfile` + `.env.production.example`. O nginx do `web` repassa o `X-Forwarded-Proto` recebido.
- Web: o cabeçalho passa a usar um DropdownMenu (Radix/shadcn) para a conta.

**Stack:** a mesma, mais `@nestjs/throttler` (API), `@radix-ui/react-dropdown-menu` (web) e a imagem `caddy:2-alpine`.

**Spec:** `docs/superpowers/specs/2026-12-13-etapa-9-portfolio-design.md`. É a autoridade: leia inteiro, inclusive a seção 13 (respostas da revisão). Design geral: seções 9, 11 e 12 de `docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md`.

## Restrições globais

**Regras das etapas anteriores** (`CLAUDE.md` e planos das Etapas 0 a 8), que continuam valendo:
- Problem Details com `detail` em pt-BR, validação → 422;
- `openapi.json` em dia (`openapi:export`/`openapi:check`); `check:bundle` limpo;
- commits pequenos em pt-BR (Conventional Commits), **sem atribuição do Claude** (nada de `Co-Authored-By`, nada de "Generated with").

**Processo:**
- **Nunca rodar dois processos de teste da API ao mesmo tempo no `db-test`.**
- Toda alteração é local ao projeto (CLAUDE.md, seção 2): dependências via `corepack pnpm --filter <app> add`.

**Anti-objetivos, que valem para toda task:**
- **Nenhum bug do catálogo muda.** Não mexa em `apps/api/src/bugs/` nem em variações de apresentação.
- **Local continua igual:** com o `.env.example`, o limite fica desligado (0), `TRUST_PROXY_HOPS=1` e `docker compose up` se comporta como antes. Nenhum teste existente pode mudar de resultado por causa das variáveis novas.
- **Nada do gabarito sai fora do admin.**

**Valores do spec, copiados:**
- **Limpeza:** sessões com `last_seen_at` (hora real) há mais de **7 dias** são apagadas com tudo o que pende delas. Contas, pacotes próprios e usuários próprios ficam. O agendador é o mesmo: na subida e a cada hora, nunca em `APP_ENV=test`.
- **Limite:**
  - `RATE_LIMIT_PER_MINUTE` e `RATE_LIMIT_LOGIN_PER_MINUTE`: padrão `0` = desligado. No `.env.production.example`, `1200` e `120`.
  - Janela de 60 s, contada por `req.ip`.
  - O limite de login vale para `POST /api/auth/login`, `register`, `confirm`, `confirm/resend`, `password/forgot` e `password/reset`. Essas rotas contam **também** no geral, e o primeiro que estourar responde.
  - **Fora:** `GET /api/health` e tudo de `/api/admin`.
  - Resposta: **429** `application/problem+json`, `title` "Muitas requisições", `detail` `Muitas requisições deste endereço. Tente de novo em ${s} s.`, cabeçalho `Retry-After: ${s}`, com `s` ≥ 1, em segundos inteiros.
- **Proxy:** `TRUST_PROXY_HOPS` (inteiro ≥ 0, padrão `1`); o modo publicação usa `2`.
- **Produção recusa** a senha `gamebug` dentro da `DATABASE_URL`, com a mesma mensagem `"valor de exemplo; troque antes de publicar"`, no caminho `DATABASE_URL`.
- **Menu:**
  - os `data-testid` continuam: `header-entrar`, `header-usuario`, `header-perfil`, `header-lista-desejos`, `header-minha-sessao`, `header-pedidos`, `header-biblioteca`, `header-sair` e `header-notificacoes` (do `Bell`);
  - o botão do avatar ganha `header-menu-conta`.

## Review Focus

1. **Suíte paralela atrás do mesmo IP com o limite ligado:** 8 workers do Playwright fazendo login e navegando não podem receber 429 com 1200/120. A Task 3 mede quantas requisições um fluxo típico faz e registra o número no commit.
2. **Cabeçalho forjado pelo cliente:** `X-Forwarded-For: 1.2.3.4` vindo do visitante não pode virar o IP dele. Um `X-Forwarded-Proto: https` forjado não pode deixar `req.secure` verdadeiro quando o salto confiável disse `http`. Teste na Task 1.
3. **A limpeza não apaga sessão viva:** uma sessão com `last_seen_at` há 6 dias fica, e uma com 8 dias some com o carrinho e os pedidos dela. Teste na Task 2.
4. **O 429 do limite chega igual para qualquer usuário:** inclusive `flaky_user`, `slow_user` e uma sessão com incidente ativo, sempre em Problem Details e nunca engolido por middleware de incidente. Teste na Task 3.
5. **Menu pelo teclado e no celular:** Enter abre o menu, as setas navegam, Esc fecha e devolve o foco ao avatar. Na gaveta do celular, todos os itens da conta continuam acessíveis sem submenu. Teste na Task 6.

---

### Task 1: Trust proxy, IP real e recusa da senha padrão do banco

**Files:**
- Modify: `apps/api/src/config/env.ts`, `apps/api/src/configure-app.ts`, `apps/api/src/admin/admin-cookie.ts`, `apps/api/src/common/public-origin.ts`, `.env.example`, `docker-compose.yml` (passa `TRUST_PROXY_HOPS`, `RATE_LIMIT_PER_MINUTE` e `RATE_LIMIT_LOGIN_PER_MINUTE` para a API, com os padrões `1`, `0` e `0`)
- Test: `apps/api/test/config/env.spec.ts`, `apps/api/test/config/trust-proxy.e2e.spec.ts` (novo)

**Interfaces:**
- Produces: em `Env`, os campos `TRUST_PROXY_HOPS: number`, `RATE_LIMIT_PER_MINUTE: number` e `RATE_LIMIT_LOGIN_PER_MINUTE: number`, todos via `intFromString(0, padrão)`. Os dois de limite entram aqui para a Task 3 só consumir.
- Também produz: `isHttps(req)` e `publicOrigin(req)` passam a usar `req.secure`/`req.protocol` (que o Express calcula pelos saltos confiáveis), e nunca mais o cabeçalho cru.

- [ ] **Step 1: Testes que falham**
  - `env.spec.ts`:
    - os padrões são `TRUST_PROXY_HOPS=1` e `RATE_LIMIT_*=0`;
    - `-1` é inválido;
    - `APP_ENV=production` com `DATABASE_URL=postgresql://gamebug:gamebug@db:5432/gamebug` lança um erro contendo `DATABASE_URL: valor de exemplo; troque antes de publicar`;
    - com a senha `s3nh4-forte`, sobe.
  - `trust-proxy.e2e.spec.ts`, com `createTestApp({ env: { TRUST_PROXY_HOPS: "1" } })` e uma rota de teste via `extraImports` que devolve `{ ip: req.ip, secure: req.secure }`:
    - `X-Forwarded-For: 1.2.3.4, 9.9.9.9` → `ip` = `9.9.9.9` (só o último salto é confiável);
    - `X-Forwarded-Proto: https` → `secure` true;
    - com `TRUST_PROXY_HOPS: "0"`, o mesmo pedido → `ip` é o do socket (`::ffff:127.0.0.1` ou `127.0.0.1`) e `secure` false.
  - Login admin pela API com `X-Forwarded-Proto: http` e `TRUST_PROXY_HOPS: "0"` → o cookie `gb_admin` **sem** `Secure`, mesmo com um segundo cabeçalho forjado.
- [ ] **Step 2: Rodar e ver falhar.** `corepack pnpm --filter api test -- test/config`
- [ ] **Step 3: Implementar**
  - As três variáveis no `envSchema`.
  - No `superRefine` de produção: `new URL(env.DATABASE_URL).password === "gamebug"` gera o issue.
  - No `configureApp`: `(http as { set(k: string, v: unknown): void }).set("trust proxy", env.TRUST_PROXY_HOPS)`.
  - `isHttps(req) = req.secure`.
  - `publicOrigin` usa `req.protocol` no lugar do cabeçalho.
  - Comentar no `.env.example` cada variável nova, em pt-BR, no estilo atual.
- [ ] **Step 4: Rodar a suíte inteira da API** (`corepack pnpm --filter api test`). Tudo verde. Os testes de e-mail que dependem da origem continuam passando.
- [ ] **Step 5: Commit** `feat(api): IP real atrás do proxy e recusa da senha padrão do banco em produção`

### Task 2: Limpeza de sessões antigas (e limite do memo de áreas)

**Files:**
- Modify: `apps/api/src/accounts/cleanup.service.ts`, `apps/api/src/areas/areas.service.ts`; `apps/api/prisma/schema.prisma` + migração, **só se** alguma relação com `TestSession` não tiver `onDelete: Cascade` (confira as 36 relações)
- Test: `apps/api/test/accounts/cleanup.spec.ts`

**Interfaces:**
- Produces: `CleanupService.run(realNow?: Date): Promise<{ contas: number; emails: number; sessoes: number }>`.

- [ ] **Step 1: Teste que falha.** O teste "sessão com 8 dias some com os dados; com 6 dias fica; conta fica":
  - criar uma conta ativa;
  - criar duas sessões dela, com `lastSeenAt` há 8 e há 6 dias;
  - fazer login do `qa_user` pela API para ter uma sessão real com dados: pôr um item no carrinho e fazer um pedido pago, se o helper de compra existir, senão só o carrinho;
  - forçar o `lastSeenAt` dela para 8 dias;
  - rodar `run()`;
  - esperar `sessoes` = 2, a sessão de 6 dias presente, a conta presente e `cartItem`/`order` dessas sessões zerados.
  - Se a migração da cascata for necessária, a migração é gerada offline como nos planos anteriores (`prisma migrate diff`).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
  - `testSession.deleteMany({ where: { lastSeenAt: { lt: limite } } })` com o mesmo `DIAS_RETIDOS = 7`.
  - No `AreasService`, limitar o `gravadas`: se passar de `10_000` entradas, `clear()`. É só um atalho: o banco garante a unicidade.
  - Logar a contagem com a mensagem, nunca com o objeto de erro cru.
- [ ] **Step 4: Rodar os testes de `accounts`, `areas` e `admin`.** Tudo verde.
- [ ] **Step 5: Commit** `feat(api): apaga sessões de teste paradas há mais de 7 dias`

### Task 3: Limite de requisições por IP

**Files:**
- Create: `apps/api/src/rate-limit/rate-limit.module.ts`, `apps/api/src/rate-limit/rate-limit.guard.ts` e `apps/api/src/rate-limit/login-limit.decorator.ts`
- Modify:
  - `apps/api/src/app.module.ts`;
  - os controllers de auth/accounts, para decorar as 6 rotas de login;
  - os controllers de health e admin, com `@SkipThrottle`;
  - `apps/api/src/configure-app.ts`, com o 429 global no OpenAPI;
  - `apps/api/openapi.json`, por `openapi:export`;
  - `packages/shared` se a mensagem morar lá, como as outras `MSG_*`.
- Test: `apps/api/test/rate-limit/rate-limit.e2e.spec.ts` (novo)

**Interfaces:**
- Consumes: `Env.RATE_LIMIT_PER_MINUTE` e `Env.RATE_LIMIT_LOGIN_PER_MINUTE` (Task 1); `req.ip` com o proxy confiável (Task 1).
- Produces: o decorator `@LimiteLogin()`. A rota decorada conta no limite `login`; a não decorada é pulada nele.

- [ ] **Step 1: Instalar.** `corepack pnpm --filter api add @nestjs/throttler`
- [ ] **Step 2: Testes que falham** (`rate-limit.e2e.spec.ts`):
  - Com `{ RATE_LIMIT_PER_MINUTE: "5" }`:
    - 5 `GET /api/games` passam e o 6º → 429, `content-type` `application/problem+json`, `Retry-After` inteiro entre 1 e 60 e `detail` casando `/^Muitas requisições deste endereço\. Tente de novo em \d+ s\.$/`;
    - `GET /api/health` continua 200 depois disso;
    - `POST /api/admin/login` não recebe o 429 do limite (recebe 401 pela senha errada).
  - Com `{ RATE_LIMIT_PER_MINUTE: "100", RATE_LIMIT_LOGIN_PER_MINUTE: "2" }`: 2 `POST /api/auth/login` (pode ser com senha errada) e o 3º → 429; `GET /api/games` continua 200.
  - Com o IP diferente via `X-Forwarded-For` e `TRUST_PROXY_HOPS=1`, o contador é separado.
  - Com os dois em `0` (padrão): 50 `GET /api/games` seguidos sem 429.
  - **Review Focus 4:** com o limite 3, logar o `flaky_user` e o `slow_user` (cada um no seu IP forjado) e passar do limite em `GET /api/auth/me`. Os dois recebem o 429 em Problem Details. Para uma sessão do `qa_user` com um incidente ativo (pela ferramenta de teste), o 4º pedido também recebe o 429 e não o efeito do incidente. Se a ordem real for "incidente primeiro", documente no guia qual vem primeiro e ajuste o teste; o importante é não sair 500 nem corpo fora do padrão.
  - O `openapi.json` exportado tem uma resposta `429` em `/api/games` e não tem em `/api/health` nem em nenhuma rota `/api/admin`.
- [ ] **Step 3: Rodar e ver falhar.**
- [ ] **Step 4: Implementar**
  - `ThrottlerModule.forRootAsync` com os limites nomeados `geral` e `login` (`ttl: 60_000`).
  - O limite `0` desliga aquele nome (`skipIf`).
  - O limite `login` é pulado nas rotas sem a metadata de `@LimiteLogin()`.
  - Uma guarda global (`APP_GUARD`) que estende `ThrottlerGuard`:
    - `getTracker` → `req.ip`;
    - `throwThrottlingException` → `ProblemException` 429 com o `detail` acima e o `Retry-After`.
  - Confira que o filtro de Problem Details preserva o cabeçalho.
  - No `buildOpenApiDocument`, um pós-processamento acrescenta a todas as operações, menos `/api/health`, a resposta `429` com a descrição "Limite de requisições do site publicado (desligado ao rodar localmente)." e o schema de Problem Details já usado.
  - Rode `corepack pnpm --filter api openapi:export`.
- [ ] **Step 5: Medir (Review Focus 1).**
  - Subir com `RATE_LIMIT_PER_MINUTE=1200` num app de teste e rodar um fluxo típico de um teste de interface pela API: login, `/auth/me`, `/session/flags`, catálogo, detalhe, carrinho e checkout. Contar as requisições.
  - Calcular quantos desses fluxos por minuto cabem em 1200 e registrar a conta na mensagem do commit.
  - Se 8 workers paralelos não couberem, subir os dois números no `.env.production.example` (Task 4) e anotar no ledger.
- [ ] **Step 6: Rodar a suíte inteira da API** e `openapi:check`. Tudo verde.
- [ ] **Step 7: Commit** `feat(api): limite de requisições por IP (desligado por padrão)`

### Task 4: Modo publicação (Caddy, HTTPS, backup)

**Files:**
- Create:
  - `docker-compose.prod.yml`;
  - `deploy/Caddyfile`;
  - `.env.production.example`;
  - `scripts/backup.sh` e `scripts/restore.sh`;
  - `scripts/smoke-prod.sh`.
- Modify: `apps/web/nginx.conf` (o repasse do proto), `.gitignore` (`backups/`), `CLAUDE.md` (a tabela de comandos ganha as linhas do modo publicação, do backup e do restore)

**Interfaces:**
- Consumes: as variáveis das Tasks 1 e 3.
- Produces:
  - o comando `docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build`;
  - as variáveis `DOMAIN`, `ACME_EMAIL` (opcional), `HTTP_PORT` (padrão 80) e `HTTPS_PORT` (padrão 443).

- [ ] **Step 1: nginx.**
  - Um `map $http_x_forwarded_proto $proto_repassado { default $scheme; https https; }`, e `proxy_set_header X-Forwarded-Proto $proto_repassado` nos dois `location` de `/api`.
  - Comentário: no modo publicação, o Caddy sempre sobrescreve esse cabeçalho. Localmente, quem forjar `https` só tira o próprio cookie admin.
  - O resto do nginx não muda: os cabeçalhos de segurança já existem. Confira só que o `X-Frame-Options SAMEORIGIN` não quebra o iframe do `/player`.
- [ ] **Step 2: `deploy/Caddyfile`.**
  - `{$DOMAIN}` com `encode gzip` e `reverse_proxy web:80` com `flush_interval -1`, por causa do tempo real.
  - O e-mail ACME opcional no bloco global.
  - Comentário: com `DOMAIN=localhost`, o certificado é interno.
- [ ] **Step 3: `docker-compose.prod.yml`.**
  - O serviço `caddy` (`caddy:2-alpine`): portas `${HTTP_PORT:-80}:80` e `${HTTPS_PORT:-443}:443`, volumes `caddy-data` e `caddy-config`, `depends_on: web`, `restart: unless-stopped`.
  - O `web` com `ports: !reset []`.
  - A `api` com `APP_ENV: production` e `TRUST_PROXY_HOPS: "2"` fixos.
  - Em todos os serviços, `logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }`.
- [ ] **Step 4: `.env.production.example`.** É o `.env.example` com:
  - `DOMAIN` e `ACME_EMAIL`;
  - `POSTGRES_PASSWORD`, `DATABASE_URL`, `SECRET_KEY` e `ADMIN_PASSWORD` com `TROQUE`;
  - um comentário com `openssl rand -hex 32`;
  - `RATE_LIMIT_PER_MINUTE=1200` e `RATE_LIMIT_LOGIN_PER_MINUTE=120`, ou os valores medidos na Task 3;
  - `APP_ENV=production`;
  - sem `WEB_PORT`.
- [ ] **Step 5: `scripts/backup.sh` / `restore.sh`.**
  - O backup roda `docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip > backups/gamebug-AAAA-MM-DD-HHMM.sql.gz`.
  - O restore recebe o arquivo, pede confirmação por `--sim` (sem ela, só explica e sai) e restaura num banco limpo.
  - Os dois aceitam `COMPOSE_FILES` para usar o override de produção.
  - `set -euo pipefail`.
- [ ] **Step 6: `scripts/smoke-prod.sh`.** Recebe a base (padrão `https://localhost:${HTTPS_PORT:-443}`) e usa `curl -k` só quando a base é localhost. Confere:
  - `/api/health` ok e a página inicial com "GameBug";
  - o login do `qa_user` com `/auth/me`;
  - o login admin com a `ADMIN_PASSWORD` do ambiente, com o `Set-Cookie` contendo `Secure`;
  - um e-mail de cadastro com link `https://` (cadastrar `smoke+<timestamp>@exemplo.test` e ler a caixa);
  - **por último**, `RATE_LIMIT_LOGIN_PER_MINUTE + 1` logins com senha errada até chegar um 429 com `Retry-After`.
- [ ] **Step 7: Verificar de verdade.**
  - Num `.env` temporário de produção, fora do Git (`DOMAIN=localhost`, `HTTP_PORT=8081`, `HTTPS_PORT=8443`, senhas não padrão), derrubar o compose local e subir o modo publicação.
  - Rodar `scripts/smoke-prod.sh https://localhost:8443` até passar.
  - Subir de novo com a senha `gamebug` na `DATABASE_URL` e confirmar que a API **não** sobe (o log cita `DATABASE_URL`).
  - Rodar `backup.sh` e `restore.sh --sim` e conferir que o login ainda funciona.
  - Derrubar com `down -v` só neste projeto de teste (`-p gamebug-prod-teste`), voltar o compose local normal e rodar `./scripts/smoke.sh`.
- [ ] **Step 8: Commit** `feat(infra): modo publicação com Caddy (HTTPS), backup e smoke de produção`

### Task 5: Checklist de deploy, README e guia público

**Files:**
- Create: `docs/deploy.md`
- Modify: `README.md` (uma seção "Publicar"), `docs/produto/90-guia-de-teste.md`

- [ ] **Step 1: `docs/deploy.md`.** Os 10 passos da seção 6 do spec, nessa ordem, em pt-BR para leigo, com os comandos prontos para copiar.
  - Na VPS, citar a Hetzner (CX22 ou equivalente, 2 vCPU e 4 GB) com "preço aproximado consultado em dezembro de 2026; confira no site", e DigitalOcean e Contabo como alternativas.
  - O domínio pode ser comprado ou ser um subdomínio gratuito (DuckDNS).
  - Deploy key só leitura no GitHub.
  - Firewall `ufw` com 22, 80 e 443, e `unattended-upgrades`.
  - Docker pela documentação oficial.
  - O comando do modo publicação e `scripts/smoke-prod.sh https://<domínio>`.
  - Atualização: `git pull` e o mesmo comando. As migrações rodam sozinhas na subida da API; confira no `Dockerfile` da API e escreva o que acontece de fato.
  - Backup: cron do usuário, com uma linha pronta, e a cópia para fora do servidor.
  - Problemas: logs, DNS ainda não propagado e restaurar o backup.
  - Segurança do dia a dia: seção 6, item 10.
- [ ] **Step 2: README.** A seção "Publicar" com 3 linhas e o link para `docs/deploy.md`.
- [ ] **Step 3: Guia.**
  - Tirar todos os "(a partir da Etapa N)" e "(Etapa N)" da tabela e do texto.
  - Conferir cada rota, usuário e campo citado contra o código. Corrigir o que divergir **no guia**, ou no código se for erro de produto do `qa_user`, e registrar no ledger.
  - Nova seção **"No site publicado"**, com o que diz a seção 7 do spec. Inclui o 429 com `Retry-After` e a dica: numa suíte grande, espere o `Retry-After` ou rode localmente, onde não há limite.
  - Nenhuma pista de bug.
- [ ] **Step 4: Testes do web** (`corepack pnpm --filter web test`). O `DocsPage` lê o markdown e não pode quebrar. Depois, `corepack pnpm format:check`.
- [ ] **Step 5: Commit** `docs: checklist de deploy e guia para o site publicado`

### Task 6: Menu novo (opção A)

**Files:**
- Create: `apps/web/src/components/ui/dropdown-menu.tsx` (shadcn, só o que for usado)
- Modify: `apps/web/src/layout/Header.tsx`, `apps/web/src/i18n/pt-BR.ts` (`t.nav.menuConta` = "Menu da conta"), `apps/web/src/layout/Header.test.tsx`; `apps/web/src/pages/locator-policy.test.tsx` se ele olhar o cabeçalho
- Test: `apps/web/src/layout/Header.test.tsx`

- [ ] **Step 1: Instalar.** `corepack pnpm --filter web add @radix-ui/react-dropdown-menu`
- [ ] **Step 2: Testes que falham** (`Header.test.tsx`):
  - **Logado, desktop:**
    - a navegação principal tem, nessa ordem, Início, Jogos, Biblioteca, Assinatura e Documentação;
    - `header-biblioteca` está na barra;
    - `header-notificacoes` e o carrinho estão visíveis;
    - Perfil, Pedidos, Lista de desejos, Minha sessão e Sair **não** aparecem antes de abrir;
    - clicar em `header-menu-conta` (`aria-haspopup="menu"`) mostra um `role="menu"` com o nome (`header-usuario`) e o usuário, e os `menuitem` Perfil, Pedidos, Lista de desejos, Minha sessão e Sair, nessa ordem, com os testids atuais;
    - clicar em Sair chama `logout`.
  - **Teclado (Review Focus 5):** foco no botão e Enter abre o menu; ArrowDown move o foco para o próximo item; Esc fecha e o foco volta ao botão.
  - **Anônimo:** Início, Jogos, Assinatura, Documentação e `header-entrar`, sem Biblioteca e sem `header-menu-conta`.
  - **Celular:**
    - a gaveta fechada não tem `aria-controls`, ou aponta para um id que existe;
    - aberta, mostra os links principais e, abaixo, o nome e Perfil, Pedidos, Lista de desejos, Minha sessão e Sair, direto e sem submenu;
    - o `aria-controls` aponta para o id da gaveta.
  - Manter os testes atuais de avatar com foto e "carregando não mostra nem Entrar nem Sair", ajustados ao menu.
  - Radix no jsdom precisa de `hasPointerCapture`/`scrollIntoView`; se faltarem, acrescente stubs no setup de testes do web.
- [ ] **Step 3: Rodar e ver falhar.**
- [ ] **Step 4: Implementar o `Header`** no tema atual: `slate-950`, destaque violeta e item ativo com fundo `slate-800`, como no mockup aprovado.
  - O `Bell` e o `CartBadge` ficam como estão, só mudam de lugar.
  - Sair continua chamando `logout()`.
  - Os links do menu são `DropdownMenuItem asChild` com `Link`.
- [ ] **Step 5: Rodar todos os testes do web** (os de página renderizam o cabeçalho), `check:bundle` e `lint`. Tudo verde.
- [ ] **Step 6: Commit** `feat(web): menu novo com a conta num menu do avatar`

### Task 7: `/login` sem sessão não mostra "sessão expirou"

**Files:**
- Modify: `apps/web/src/auth/AuthProvider.tsx` e/ou `apps/web/src/auth/RequireAuth.tsx`, conforme a causa
- Test: `apps/web/src/pages/LoginPage.test.tsx` ou `apps/web/src/auth/*.test.tsx`

- [ ] **Step 1: Reproduzir primeiro** (superpowers:systematic-debugging).
  - No Docker local, abra `/login` numa janela anônima e depois em outros estados: com as flags velhas no storage depois de uma sessão vencida, depois de Sair, com o cookie de renovação vencido.
  - Anote qual estado leva a `/login?expirou=1` **sem** ter havido uma sessão viva nesta visita.
  - Regra de produto: o aviso aparece só quando havia sessão e ela expirou. "Sair" e "nunca entrou" não mostram o aviso.
- [ ] **Step 2: Teste que falha** com esse estado exato. Também um teste de que a expiração legítima continua levando a `/login?expirou=1&volta=...`.
- [ ] **Step 3: Corrigir na camada certa e ver passar.**
- [ ] **Step 4: Rodar todos os testes do web.**
- [ ] **Step 5: Commit** `fix(web): /login sem sessão não mostra o aviso de sessão expirada`

### Task 8: Pendências baratas

**Files:** conforme cada item. Teste junto de cada mudança de comportamento.

Faça, nesta ordem, os que couberem sem mudar comportamento de produto nem bugs. Cada um tem o seu commit pequeno.
1. `admin/api.ts`: `Headers` perdidos no spread, e `Content-Type` em POST sem corpo.
2. `admin-packs.controller`: find não nulo → 404 ou 500 claro em Problem Details, com teste.
3. Os testes que faltam no admin: 75 bugs (422) e exatamente 74 (201); logout fechando as docs.
4. O teste unitário do meio-dia (`test/helpers/meio-dia.ts`).
5. O admin: o foco volta depois de excluir, e o erro de exclusão não some se o formulário abrir no meio.
6. `area`, `tipo` e `severidade` como enums do Zod no admin, com o `openapi-admin.json` reexportado.
7. `logger.error` com objeto cru (`area.middleware.ts:29`): passar a mensagem e o stack.

- [ ] **Step 1:** para cada item, teste → ver falhar (quando houver comportamento) → corrigir → ver passar → commit `fix(...)`/`test(...)`.
- [ ] **Step 2:** rodar as suítes da API e do web inteiras, `lint`, `typecheck` e `format:check`.
- [ ] **Step 3:** listar no ledger os itens que ficaram de fora, para atualizar as memórias de pendências.

### Task 9: Verificação final no Docker e no navegador

- [ ] **Step 1:** `docker compose up --build -d` com o `.env` local e `./scripts/smoke.sh` → ok.
- [ ] **Step 2:** no navegador (Playwright MCP), em `http://127.0.0.1:8180`:
  - o menu novo logado com o `qa_user`: abrir, navegar e Sair;
  - celular (390×844): a gaveta;
  - `/login` numa aba nova sem sessão: sem o aviso;
  - `/docs/90-guia-de-teste` com a seção nova;
  - o Swagger mostra o 429 em uma rota;
  - nenhum erro no console.
- [ ] **Step 3:** `corepack pnpm lint`, `typecheck`, `format:check`, `test` (API e web, sem paralelo no `db-test`) e `openapi:check`. Anotar os totais no ledger.
