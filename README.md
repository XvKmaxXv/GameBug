# GameBug

> **Ambiente de treino para QA.** O GameBug é um site de jogos **fictício**, feito para praticar testes manuais, automação de interface e testes de API, com a ferramenta de testes de sua preferência. Jogos, pagamentos e dados são fictícios: **não use dados reais**. Os bugs do site são plantados de propósito.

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

A porta padrão é 8180 para não disputar a 8080 com outros programas. Para usar outra, mude `WEB_PORT` no `.env`. Se `localhost` não responder no Windows, use `127.0.0.1` no lugar. O site só escuta nesta máquina; para abrir de outro aparelho da rede, ponha `WEB_BIND=0.0.0.0` no `.env`.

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

## Painel admin

O painel do dono do site, fora do treino: mostra o gabarito de cada sessão. Não use durante um treino.

- Endereço: http://localhost:8180/admin
- Login: usuário `admin` e a senha da `ADMIN_PASSWORD` do `.env`. O login vale por 8 horas, sem renovação.
- Swagger do admin: http://localhost:8180/api/admin/docs (só depois do login no painel; sem ele, 401). O documento fica versionado em `apps/api/openapi-admin.json`.

| Tela     | Para quê                                                                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Sessões  | Lista de sessões com filtros (usuário, seed, datas em Brasília) e o detalhe: bugs ativos, áreas exercitadas, incidentes e eventos |
| Bugs     | Catálogo de bugs com filtros, a prévia do sorteio do `chaos_user` para uma seed e as seeds conhecidas                             |
| Pacotes  | Pacotes fixos (só leitura) e pacotes próprios, criados, editados e excluídos aqui                                                 |
| Usuários | Usuários fixos, usuários próprios (com um pacote; senha `gamebug123`) e as contas cadastradas                                     |
| Telas    | Política de localizadores: cada tela do site é `com_testid` ou `sem_nada` (só roles, labels e textos)                             |
| Banco    | Esquema do banco (tabelas e colunas), a conexão e consultas prontas                                                               |

Consultas prontas da tela Banco (as mesmas de `SCHEMA_EXAMPLES`, em `apps/api/src/admin/schema-examples.ts`), para rodar no psql do contêiner com `docker compose exec db psql -U gamebug -d gamebug`:

```sql
-- Bugs ativos das sessões de uma seed
SELECT id, username, started_at, active_bugs FROM test_sessions WHERE seed = 'cat-0005' ORDER BY started_at DESC;
-- Áreas exercitadas por sessão
SELECT session_id, area, real_at FROM session_events WHERE kind = 'area' ORDER BY session_id, real_at;
-- Áreas que nenhuma sessão de um usuário exercitou
SELECT a.area FROM unnest(ARRAY['autenticacao', 'catalogo', 'checkout', 'incidentes', 'notificacoes', 'profile', 'rental', 'subscription']) AS a(area) WHERE NOT EXISTS (SELECT 1 FROM session_events e JOIN test_sessions s ON s.id = e.session_id WHERE s.username = 'chaos_user' AND e.kind = 'area' AND e.area = a.area) ORDER BY a.area;
```

As **áreas exercitadas** são uma aproximação: a primeira chamada da sessão a uma rota do produto marca a área daquela rota. O login sempre marca `autenticacao` (toda sessão começa por ele). As chamadas que o site faz em toda página (`/api/auth/me`, `/api/session/flags`, `/api/cart`, `/api/notifications` e o canal em tempo real, no GET) não marcam nada. Bugs de frontend contam a área da rota da API que a tela chama.

## Publicar

O GameBug pode ir para a internet num servidor Linux simples, com Docker e HTTPS automático (Caddy). O modo publicação usa o `docker-compose.prod.yml` e o modelo `.env.production.example`; no PC, serve para testar com `DOMAIN=localhost`.

Passo a passo, com os comandos prontos, backup e solução de problemas: [Publicar o GameBug](docs/deploy.md).

O que está protegido e os riscos aceitos: [Segurança do GameBug](docs/seguranca.md).

## Documentos

- [Documento de design](docs/superpowers/specs/2026-11-28-site-jogos-qa-design.md)
- [Plano da Etapa 0](docs/superpowers/plans/2026-11-28-etapa-0-fundacao.md)
- [Documentação oficial do produto](docs/produto/)
- [Contratação de QA e requisitos do GameBug](docs/qa/requisitos-gamebug.md): o que o QA valida, o que esperar e onde conferir (também no site, em `/docs/comece-aqui`)
- [Plano de testes para o QA contratado](docs/qa/plano-de-testes.md): estratégia, backlog de cenários, padrões de automação, CI e checklist para começar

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
