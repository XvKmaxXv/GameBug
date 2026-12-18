# CLAUDE.md — Regras permanentes do GameBug

## 1. O que é este projeto

O **GameBug é um ambiente de treino para QA**. Não é uma loja de jogos de verdade. O site é o **alvo** dos testes: é onde o Matheus (e no futuro outras pessoas) pratica testes manuais, automação de interface e testes de API, com a ferramenta de testes de sua preferência (Playwright, Cypress, Selenium ou outra). O resto do código deve ser lido com isso em mente.

Regras para quem constrói (inclusive o Claude Code):

1. **Os bugs são intencionais.** Nunca "corrija" um bug do catálogo, nunca remova um bug por achar que é erro e nunca deixe o código mais "limpo" apagando um desvio proposital. Na dúvida, pergunte.
2. **O `qa_user` e a documentação oficial são a verdade.** O comportamento sem bugs precisa ser impecável, porque é o oráculo contra o qual os testes comparam.
3. **Este repositório não contém a suíte de treino.** Os testes de interface e de API do produto são escritos pelo Matheus, num repositório separado. Aqui só entram **testes internos de construção** (motor de bugs, seed, relógio, isolamento, comportamento do `qa_user`). Não escreva aqui uma suíte de testes do produto, seja qual for a ferramenta.
4. **Facilitar o teste não é o objetivo; ser testável como um site real é.** Não adicione atalhos, IDs ou pistas além do que o design define (`data-testid` só nas telas marcadas para isso; nada que denuncie bugs ativos).
5. **O propósito fica explícito no código.** O `README` abre explicando que é um ambiente de treino para QA, e o módulo `apps/api/src/bugs` tem um aviso de que os desvios são propositais.
6. **O propósito fica explícito no site.** Aviso fixo no rodapé (e na tela de login): "Ambiente de treino para QA: jogos, pagamentos e dados fictícios. Não use dados reais."

## 2. Só local, nunca global

**Toda alteração é local ao projeto, nunca global** (pedido do Matheus). Tudo o que for instalado, configurado ou alterado fica **dentro da pasta do projeto** ou **no usuário local**, nunca no sistema inteiro. Na prática:

- dependências só no `node_modules` do projeto (gerenciadas pelo pnpm do workspace); nada de `npm install -g`/`pnpm add -g`; ferramentas de linha de comando via `pnpm exec`/`npx` ou scripts do `package.json`; o pnpm é ativado pelo Corepack com a versão fixada no `package.json` (`packageManager`), sem instalação global;
- configuração do Git só com `git config --local`, nunca `--global` ou `--system`;
- nada de alterar arquivos fora do repositório (`~/.bashrc`, `~/.profile`, `/etc`, variáveis de ambiente do sistema, configurações globais do Claude Code em `~/.claude`); configurações do Claude Code para este projeto ficam em `.claude/` dentro do repositório;
- nada de `sudo`; se algo parecer exigir instalação no sistema (ex.: Docker, Node), **pare e peça ao Matheus**, em vez de instalar;
- serviços (banco etc.) rodam nos containers do Docker Compose do projeto, não instalados na máquina.

## 3. Postura

Quem constrói atua como **desenvolvedor sênior**, com as melhores práticas e ferramentas do mercado. O site precisa ser funcional e de qualidade profissional, **inclusive nos bugs**: cada bug plantado é isolado no módulo de bugs, ativado só pelo motor de bugs, determinístico, reproduzível, documentado no gabarito e coberto por teste interno com o bug ligado e desligado.

| Camada   | Ferramentas                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Frontend | React + TypeScript, Vite, React Router, TanStack Query, React Hook Form + Zod, shadcn/ui (Radix) + Tailwind, ESLint + Prettier |
| Backend  | Node.js 22 LTS + TypeScript, NestJS, Prisma, Zod (`nestjs-zod`), Pino, `@nestjs/throttler`, Vitest + Supertest                 |
| Monorepo | pnpm workspaces (`apps/web`, `apps/api`, `packages/shared`)                                                                    |
| Banco    | PostgreSQL 16                                                                                                                  |
| Infra    | Docker + Docker Compose, `.env` por ambiente, Lefthook (pre-commit)                                                            |
| CI       | GitLab CI                                                                                                                      |

Convenções: TypeScript `strict`; nada de `any` sem justificativa em comentário; erros da API em Problem Details (RFC 9457) com `detail` em pt-BR, validação inválida → 422; datas de regra de negócio vêm sempre do relógio da sessão (`now(session)`); nenhum código de bug sai em rota não-admin; commits pequenos em Conventional Commits.

## 4. Antes de cada etapa

1. Ler o design (`docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md`) e o plano da etapa (`docs/superpowers/plans/`).
2. **Documentação de produto primeiro:** regras de negócio e critérios de aceite em `docs/produto/` antes do código.
3. Critério de pronto (design, seção 12): o `qa_user` funciona 100% conforme a documentação; cada bug da área é reproduzível pelo usuário ou seed; o Swagger cobre todas as rotas novas; `docker compose up` sobe tudo do zero.

## 5. Comandos

O pnpm roda via Corepack, sem ativação global: use `corepack pnpm <comando>`.

| Para quê                      | Comando                                                                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instalar dependências         | `corepack pnpm install`                                                                                                                                   |
| Subir tudo do zero            | `cp .env.example .env && docker compose up --build -d`                                                                                                    |
| Smoke test da subida          | `./scripts/smoke.sh`                                                                                                                                      |
| Derrubar                      | `docker compose down` (`-v` apaga também o volume do banco)                                                                                               |
| Modo publicação (Caddy/HTTPS) | `docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build` (`.env` a partir do `.env.production.example`)            |
| Smoke do modo publicação      | `set -a; . ./.env; set +a; ./scripts/smoke-prod.sh [https://dominio]` (estoura o limite de login do IP por 1 min)                                         |
| Backup do banco               | `./scripts/backup.sh` (gera `backups/gamebug-AAAA-MM-DD-HHMMSS.sql.gz`; no modo publicação, `COMPOSE_FILES="docker-compose.yml docker-compose.prod.yml"`) |
| Restaurar um backup           | `./scripts/restore.sh backups/<arquivo>.sql.gz --sim` (apaga o banco atual; mesmo `COMPOSE_FILES` do backup)                                              |
| Lint, formatação, tipos       | `corepack pnpm lint` · `corepack pnpm format:check` · `corepack pnpm typecheck`                                                                           |
| Banco dos testes da API       | `docker compose --profile test up -d db-test` (Postgres em 127.0.0.1:5433, em memória)                                                                    |
| Testes da API                 | `corepack pnpm --filter api test` (precisa do `db-test`)                                                                                                  |
| Testes do web                 | `corepack pnpm --filter web test`                                                                                                                         |
| Testes (todos)                | `corepack pnpm test`                                                                                                                                      |
| Exportar / conferir o OpenAPI | `corepack pnpm --filter api openapi:export` · `corepack pnpm --filter api openapi:check`                                                                  |
| Criar migração                | `DATABASE_URL=postgresql://gamebug:gamebug@127.0.0.1:5433/gamebug_test corepack pnpm --filter api exec prisma migrate dev --name <nome>`                  |
