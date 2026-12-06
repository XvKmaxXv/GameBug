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

# Login do qa_user e /api/auth/me com o token.
login=$(curl -fsS -m 5 -H 'content-type: application/json' \
  -d '{"usuario":"qa_user","senha":"'"${TEST_USERS_PASSWORD:-gamebug123}"'"}' "${BASE}/api/auth/login") || {
  echo "FALHOU: login do qa_user não respondeu 200"
  exit 1
}
token=$(sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p' <<<"$login")
if [ -z "$token" ]; then
  echo "FALHOU: login do qa_user sem access_token"
  exit 1
fi
if ! curl -fsS -m 5 -o /dev/null -H "Authorization: Bearer ${token}" "${BASE}/api/auth/me"; then
  echo "FALHOU: /api/auth/me não respondeu 200 com o token"
  exit 1
fi

# Biblioteca do qa_user: 2 jogos comprados e 2 alugados (forma { comprados, alugados }).
library=$(curl -fsS -m 5 -H "Authorization: Bearer ${token}" "${BASE}/api/library") || {
  echo "FALHOU: /api/library não respondeu 200 com o token"
  exit 1
}
comprados=$(sed -n 's/.*"comprados":\[\(.*\)\],"alugados".*/\1/p' <<<"$library")
alugados=$(sed -n 's/.*"alugados":\[\(.*\)\].*/\1/p' <<<"$library")
if [ "$(grep -o '"jogo_id"' <<<"$comprados" | wc -l)" -ne 2 ] ||
  [ "$(grep -o '"jogo_id"' <<<"$alugados" | wc -l)" -ne 2 ]; then
  echo "FALHOU: /api/library do qa_user não tem 2 comprados e 2 alugados"
  exit 1
fi

# Catálogo: os 40 jogos fixos foram carregados.
games=$(curl -fsS -m 5 "${BASE}/api/games") || {
  echo "FALHOU: /api/games não respondeu 200"
  exit 1
}
if ! grep -q '"total":40' <<<"$games"; then
  echo "FALHOU: /api/games não tem total 40"
  exit 1
fi

# Planos: Básico e Premium.
plans=$(curl -fsS -m 5 -H "Authorization: Bearer ${token}" "${BASE}/api/plans") || {
  echo "FALHOU: /api/plans não respondeu 200 com o token"
  exit 1
}
if [ "$(grep -o '"id":"\(basico\|premium\)"' <<<"$plans" | wc -l)" -ne 2 ]; then
  echo "FALHOU: /api/plans não tem os 2 planos"
  exit 1
fi

# Assinatura: o qa_user nunca assinou (404).
status=$(curl -s -m 5 -o /dev/null -w '%{http_code}' -H "Authorization: Bearer ${token}" "${BASE}/api/subscription")
if [ "$status" != "404" ]; then
  echo "FALHOU: /api/subscription do qa_user deveria dar 404 (deu ${status})"
  exit 1
fi

echo "smoke OK"
