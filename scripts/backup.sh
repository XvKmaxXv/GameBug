#!/usr/bin/env bash
# Backup do banco do GameBug: pg_dump compactado e datado em backups/gamebug-AAAA-MM-DD-HHMMSS.sql.gz.
# Uso (local):              ./scripts/backup.sh
# Uso (modo publicação):    COMPOSE_FILES="docker-compose.yml docker-compose.prod.yml" ./scripts/backup.sh
# O docker compose também respeita COMPOSE_PROJECT_NAME e COMPOSE_ENV_FILES, se definidos.
set -euo pipefail

cd "$(dirname "$0")/.."

args=()
for arquivo in ${COMPOSE_FILES:-docker-compose.yml}; do
  args+=(-f "$arquivo")
done

mkdir -p backups
destino="backups/gamebug-$(date +%Y-%m-%d-%H%M%S).sql.gz"
parcial="${destino}.parcial"
trap 'rm -f "$parcial"' EXIT

# Usuário e banco vêm das variáveis do próprio container do banco.
docker compose "${args[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip >"$parcial"
mv "$parcial" "$destino"

echo "Backup gravado em ${destino} ($(wc -c <"$destino") bytes)."
