#!/usr/bin/env bash
# Restaura um backup do scripts/backup.sh num banco limpo. APAGA o banco atual (contas, pedidos, sessões).
# Uso (local):              ./scripts/restore.sh backups/gamebug-AAAA-MM-DD-HHMMSS.sql.gz --sim
# Uso (modo publicação):    COMPOSE_FILES="docker-compose.yml docker-compose.prod.yml" ./scripts/restore.sh <arquivo> --sim
# O docker compose também respeita COMPOSE_PROJECT_NAME e COMPOSE_ENV_FILES, se definidos.
set -euo pipefail

cd "$(dirname "$0")/.."

arquivo="${1:-}"
confirmacao="${2:-}"

if [ -z "$arquivo" ] || [ "$confirmacao" != "--sim" ]; then
  cat <<'AJUDA'
Uso: ./scripts/restore.sh <arquivo .sql.gz> --sim

Restaura um backup gerado pelo scripts/backup.sh. O banco atual é APAGADO e recriado vazio antes da
restauração: tudo o que foi feito depois do backup se perde. A API fica parada durante a restauração.
Para confirmar, repita o comando com --sim no fim.
AJUDA
  exit 1
fi

if [ ! -f "$arquivo" ]; then
  echo "Arquivo não encontrado: ${arquivo}"
  exit 1
fi
# Confere o arquivo antes de apagar qualquer coisa.
gzip -t "$arquivo"

args=()
for f in ${COMPOSE_FILES:-docker-compose.yml}; do
  args+=(-f "$f")
done
compose() { docker compose "${args[@]}" "$@"; }

echo "Parando a API..."
compose stop api
# Daqui em diante, uma falha deixa a API parada e o banco talvez pela metade.
# EXIT com marcador (e não ERR): o set -e sai também de dentro da função compose, onde o ERR não chega.
no_meio=sim
trap '[ "$no_meio" = sim ] && echo "FALHOU: a restauração parou no meio. A API está parada e o banco pode estar incompleto. Rode o restore de novo com o mesmo arquivo (e o mesmo COMPOSE_FILES)."' EXIT

echo "Recriando o banco vazio..."
# dropdb/createdb conectam no banco de manutenção (postgres); --force derruba conexões que sobraram.
compose exec -T db sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" -O "$POSTGRES_USER" "$POSTGRES_DB"'

echo "Restaurando ${arquivo}..."
gzip -dc "$arquivo" | compose exec -T db sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null'

no_meio=nao
echo "Subindo a API de novo..."
# Só a API que foi parada: um "up" sem o COMPOSE_FILES certo reaplicaria a configuração local por cima da de produção.
compose start api

echo "Restauração concluída."
