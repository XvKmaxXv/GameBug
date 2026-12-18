# syntax=docker/dockerfile:1
# API do GameBug. Contexto de build: raiz do repositório.

FROM node:22-alpine AS base
# Corepack ativado só dentro desta imagem (a versão do pnpm vem do packageManager).
RUN corepack enable && apk add --no-cache openssl
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma apps/api/prisma
RUN pnpm install --frozen-lockfile --filter "api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @gamebug/shared build \
 && pnpm --filter api build \
 && pnpm --filter api deploy --legacy --prod /out \
 && cd /out && node node_modules/prisma/build/index.js generate

FROM node:22-alpine AS runtime
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
# Aplica as migrações e sobe a API (que não sobe sem SECRET_KEY e ADMIN_PASSWORD válidos).
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && exec node dist/main.js"]
