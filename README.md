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
| Site    | http://localhost:8080                  |
| Swagger | http://localhost:8080/api/docs         |
| ReDoc   | http://localhost:8080/api/redoc        |
| OpenAPI | http://localhost:8080/api/openapi.json |

## Documentos

- [Documento de design](docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md)
- [Plano da Etapa 0](docs/superpowers/plans/2026-11-28-etapa-0-fundacao.md)
- [Documentação oficial do produto](docs/produto/)

## Comandos

O pnpm roda via Corepack, sem ativação global: `corepack pnpm <comando>`.

| Para quê                | Comando                                                                         |
| ----------------------- | ------------------------------------------------------------------------------- |
| Instalar dependências   | `corepack pnpm install`                                                         |
| Lint, formatação, tipos | `corepack pnpm lint` · `corepack pnpm format:check` · `corepack pnpm typecheck` |
| Testes                  | `corepack pnpm test`                                                            |
