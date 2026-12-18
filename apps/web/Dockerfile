# syntax=docker/dockerfile:1
# Frontend do GameBug. Contexto de build: raiz do repositório.

FROM node:22-alpine AS build
# Corepack ativado só dentro desta imagem (a versão do pnpm vem do packageManager).
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter "web..."
COPY packages/shared packages/shared
COPY docs/produto docs/produto
COPY docs/qa/requisitos-gamebug.md docs/qa/requisitos-gamebug.md
COPY apps/web apps/web
RUN pnpm --filter web build

FROM nginx:1.27-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
