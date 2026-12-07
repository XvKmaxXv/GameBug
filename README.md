# GameBug

> **Ambiente de treino para QA.** O GameBug é um site de jogos **fictício**, feito para praticar testes manuais, automação de interface (Playwright) e testes de API. Jogos, pagamentos e dados são fictícios: **não use dados reais**. Os bugs do site são plantados de propósito.

## Pré-requisitos

- [Docker](https://www.docker.com/) com Docker Compose
- Node.js 22+ com Corepack (só para desenvolvimento fora do Docker)

## Como subir

```bash
cp .env.example .env
docker compose up --build
```

## URLs

| O quê   | URL                                    |
| ------- | -------------------------------------- |
| Site    | http://localhost:8180                  |
| Swagger | http://localhost:8180/api/docs         |
| ReDoc   | http://localhost:8180/api/redoc        |
| OpenAPI | http://localhost:8180/api/openapi.json |

A porta padrão é 8180 para não disputar a 8080 com outros programas. Para usar outra, mude `WEB_PORT` no `.env`. Se `localhost` não responder no Windows, use `127.0.0.1` no lugar.

## Usuários de teste

Todos os usuários de teste usam a senha `gamebug123`. O `qa_user` é a referência, sem bugs.

| O quê                                                   | Onde                                                                                                 |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Lista de usuários e ferramentas (seed, relógios, reset) | [Guia de teste](docs/produto/90-guia-de-teste.md), também em `/docs/90-guia-de-teste` no site        |
| Caixa de e-mail simulada                                | http://localhost:8180/inbox (o site nunca envia e-mail de verdade)                                   |
| Carrinho e compra                                       | http://localhost:8180/carrinho (regras em [Carrinho e compra](docs/produto/05-carrinho-e-compra.md)) |
| Aluguel                                                 | http://localhost:8180/biblioteca (regras em [Aluguel](docs/produto/06-aluguel.md))                   |
| Assinatura                                              | http://localhost:8180/assinatura (regras em [Assinatura](docs/produto/07-assinatura.md))             |
| Área do usuário                                         | http://localhost:8180/perfil (regras em [Área do usuário](docs/produto/08-area-do-usuario.md))       |
| Catálogo de jogos                                       | http://localhost:8180/jogos (regras em [Catálogo](docs/produto/04-catalogo.md))                      |

## Documentos

- [Documento de design](docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md)
- [Plano da Etapa 0](docs/superpowers/plans/2026-11-28-etapa-0-fundacao.md)
- [Documentação oficial do produto](docs/produto/)

## Comandos

O pnpm roda via Corepack, sem ativação global: `corepack pnpm <comando>`.

| Para quê                      | Comando                                                                                                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Instalar dependências         | `corepack pnpm install`                                                                                                                  |
| Subir tudo do zero            | `cp .env.example .env && docker compose up --build -d`                                                                                   |
| Smoke test da subida          | `./scripts/smoke.sh`                                                                                                                     |
| Derrubar                      | `docker compose down` (`-v` apaga também o volume do banco)                                                                              |
| Lint, formatação, tipos       | `corepack pnpm lint` · `corepack pnpm format:check` · `corepack pnpm typecheck`                                                          |
| Banco dos testes da API       | `docker compose --profile test up -d db-test` (Postgres em 127.0.0.1:5433, em memória)                                                   |
| Testes da API                 | `corepack pnpm --filter api test` (precisa do `db-test`)                                                                                 |
| Testes do web                 | `corepack pnpm --filter web test`                                                                                                        |
| Testes (todos)                | `corepack pnpm test`                                                                                                                     |
| Exportar / conferir o OpenAPI | `corepack pnpm --filter api openapi:export` · `corepack pnpm --filter api openapi:check`                                                 |
| Criar migração                | `DATABASE_URL=postgresql://gamebug:gamebug@127.0.0.1:5433/gamebug_test corepack pnpm --filter api exec prisma migrate dev --name <nome>` |
