#!/usr/bin/env bash
# Smoke test da subida do GameBug: espera a API ficar saudável e confere o site e o Swagger.
set -euo pipefail

# 127.0.0.1, não "localhost": no Windows, localhost pode resolver para ::1 e cair em
# outro processo escutando na mesma porta em IPv6.
BASE="${SMOKE_BASE_URL:-http://127.0.0.1:${WEB_PORT:-8080}}"

echo "Esperando ${BASE}/api/health (até 60 s)..."
ok=""
for _ in $(seq 1 60); do
  if curl -fsS -m 5 "${BASE}/api/health" 2>/dev/null | grep -q '"ok"'; then
    ok="sim"
    break
  fi
  sleep 1
done
if [ -z "$ok" ]; then
  echo "FALHOU: /api/health não respondeu ok em 60 s"
  exit 1
fi

if ! home=$(curl -fsS -m 5 "${BASE}/"); then
  echo "FALHOU: / não respondeu 200"
  exit 1
fi
if ! grep -q "GameBug" <<<"$home"; then
  echo "FALHOU: / não contém GameBug"
  exit 1
fi

if ! curl -fsS -m 5 -o /dev/null "${BASE}/api/docs"; then
  echo "FALHOU: /api/docs não respondeu 200"
  exit 1
fi

echo "smoke OK"
