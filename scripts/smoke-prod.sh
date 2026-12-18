#!/usr/bin/env bash
# Smoke test do modo publicação (Caddy + HTTPS). Roda contra o site já no ar:
#   ADMIN_PASSWORD=... RATE_LIMIT_LOGIN_PER_MINUTE=600 ./scripts/smoke-prod.sh [base]
# A base padrão é https://localhost:${HTTPS_PORT:-443}. O certificado só é ignorado (curl -k) quando a base é
# localhost, cujo certificado o Caddy emite sozinho. Lê do ambiente ADMIN_PASSWORD (obrigatória),
# RATE_LIMIT_LOGIN_PER_MINUTE (padrão 600) e TEST_USERS_PASSWORD (padrão gamebug123); o jeito simples é
#   set -a; . ./.env; set +a; ./scripts/smoke-prod.sh
# ATENÇÃO: o último passo estoura de propósito o limite de login deste IP (fica bloqueado por até 1 minuto).
set -euo pipefail

BASE="${1:-https://localhost:${HTTPS_PORT:-443}}"
BASE="${BASE%/}"
LIMITE_LOGIN="${RATE_LIMIT_LOGIN_PER_MINUTE:-600}"

if [ -z "${ADMIN_PASSWORD:-}" ]; then
  echo "FALHOU: defina ADMIN_PASSWORD (a senha do admin do .env do modo publicação)"
  exit 1
fi
if ! [ "$LIMITE_LOGIN" -gt 0 ] 2>/dev/null; then
  echo "FALHOU: RATE_LIMIT_LOGIN_PER_MINUTE precisa ser maior que 0 no modo publicação (veio ${LIMITE_LOGIN})"
  exit 1
fi

opcoes=(-sS -m 10)
case "$BASE" in
  https://localhost | https://localhost:*) opcoes+=(-k) ;;
esac
req() { curl "${opcoes[@]}" "$@"; }
# Escapa \ e " para interpolar um valor dentro de um texto JSON.
json() { local v="${1//\\/\\\\}"; printf '%s' "${v//\"/\\\"}"; }

echo "Esperando ${BASE}/api/health (até 90 s)..."
ok=""
for _ in $(seq 1 90); do
  if req -f "${BASE}/api/health" 2>/dev/null | grep -q '"ok"'; then
    ok="sim"
    break
  fi
  sleep 1
done
if [ -z "$ok" ]; then
  echo "FALHOU: /api/health não respondeu ok em 90 s"
  exit 1
fi
echo "ok: /api/health"

home=$(req -f "${BASE}/") || {
  echo "FALHOU: / não respondeu 200"
  exit 1
}
if ! grep -q "GameBug" <<<"$home"; then
  echo "FALHOU: / não contém GameBug"
  exit 1
fi

# HSTS no domínio publicado (em localhost o Caddy não manda, de propósito).
case "$BASE" in
  https://localhost | https://localhost:*) ;;
  *)
    if ! req -o /dev/null -D - "${BASE}/" | grep -qi '^strict-transport-security: max-age=31536000'; then
      echo "FALHOU: / sem Strict-Transport-Security"
      exit 1
    fi
    ;;
esac
echo "ok: página inicial"

# Login do qa_user e /api/auth/me com o token.
login=$(req -f -H 'content-type: application/json' \
  -d '{"usuario":"qa_user","senha":"'"$(json "${TEST_USERS_PASSWORD:-gamebug123}")"'"}' "${BASE}/api/auth/login") || {
  echo "FALHOU: login do qa_user não respondeu 200"
  exit 1
}
token=$(sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p' <<<"$login")
if [ -z "$token" ]; then
  echo "FALHOU: login do qa_user sem access_token"
  exit 1
fi
if ! req -f -o /dev/null -H "Authorization: Bearer ${token}" "${BASE}/api/auth/me"; then
  echo "FALHOU: /api/auth/me não respondeu 200 com o token"
  exit 1
fi
echo "ok: login do qa_user e /api/auth/me"

# Login admin: o cookie gb_admin precisa sair com Secure. A segunda tentativa forja X-Forwarded-Proto: http;
# o Caddy sobrescreve o cabeçalho com o protocolo real, então o cookie continua Secure.
corpo_admin='{"usuario":"admin","senha":"'"$(json "$ADMIN_PASSWORD")"'"}'
for forjado in "" "X-Forwarded-Proto: http"; do
  extra=()
  [ -n "$forjado" ] && extra=(-H "$forjado")
  resposta=$(req -D - -o /dev/null -H 'content-type: application/json' ${extra[@]+"${extra[@]}"} -d "$corpo_admin" \
    "${BASE}/api/admin/login")
  if ! grep -qi '^HTTP/[0-9.]* 200' <<<"$resposta"; then
    echo "FALHOU: login admin${forjado:+ (com ${forjado})} não respondeu 200"
    echo "$resposta" | head -5
    exit 1
  fi
  cookie=$(grep -i '^set-cookie: gb_admin=' <<<"$resposta" || true)
  if ! grep -qi '; *secure' <<<"$cookie"; then
    echo "FALHOU: cookie gb_admin sem Secure${forjado:+ (com ${forjado})}: ${cookie:-ausente}"
    exit 1
  fi
done
echo "ok: login admin com cookie Secure (inclusive com X-Forwarded-Proto: http forjado)"

# Cadastro: o e-mail de confirmação precisa trazer link https:// (protocolo real repassado até a API).
email="smoke+$(date +%s)@exemplo.test"
if ! req -f -o /dev/null -H 'content-type: application/json' \
  -d '{"nome":"Smoke Prod","email":"'"$email"'","senha":"segredo123"}' "${BASE}/api/auth/register"; then
  echo "FALHOU: cadastro de ${email} não respondeu 201"
  exit 1
fi
caixa=$(req -f -G --data-urlencode "to=${email}" "${BASE}/api/inbox") || {
  echo "FALHOU: /api/inbox não respondeu 200"
  exit 1
}
link=$(grep -o '"links":\["[^"]*"' <<<"$caixa" | head -1 | sed 's/.*\["//; s/"$//')
case "$link" in
  https://*) echo "ok: e-mail de cadastro com link ${link%%\?*}" ;;
  *)
    echo "FALHOU: o e-mail de cadastro deveria ter link https:// (veio: ${link:-nenhum})"
    exit 1
    ;;
esac

# Por último: logins errados até o limite responder 429 com Retry-After. As requisições anteriores também
# contaram, então o 429 chega em no máximo LIMITE_LOGIN + 1 tentativas. Vão todas num curl só, na mesma
# conexão: um curl por tentativa levaria mais que a janela de 60 s e nunca estouraria o limite.
corpo_errado='{"usuario":"smoke_inexistente","senha":"senha-errada-123"}'
urls=()
for _ in $(seq 1 $((LIMITE_LOGIN + 1))); do
  urls+=("${BASE}/api/auth/login" -o /dev/null)
done
codigos=$(req -m 120 -H 'content-type: application/json' -d "$corpo_errado" -w '%{http_code}\n' "${urls[@]}")
primeiro=$(grep -n '^429' <<<"$codigos" | head -1 || true)
if [ -z "$primeiro" ]; then
  echo "FALHOU: $((LIMITE_LOGIN + 1)) logins errados e nenhum 429 (códigos: $(sort <<<"$codigos" | uniq -c | tr -s ' \n' ' '))"
  exit 1
fi
tentativa=${primeiro%%:*}
# O IP continua bloqueado: mais uma tentativa traz o 429 com os cabeçalhos.
resposta=$(req -D - -o /dev/null -H 'content-type: application/json' -d "$corpo_errado" "${BASE}/api/auth/login")
if ! grep -qi '^HTTP/[0-9.]* 429' <<<"$resposta"; then
  echo "FALHOU: depois do 429, a tentativa seguinte deveria continuar 429"
  echo "$resposta" | head -5
  exit 1
fi
retry=$(grep -i '^retry-after:' <<<"$resposta" | head -1 | sed 's/^[^:]*: *//' | tr -d '\r' || true)
if ! [ "${retry:-0}" -ge 1 ] 2>/dev/null; then
  echo "FALHOU: 429 sem Retry-After válido (veio '${retry}')"
  exit 1
fi
echo "ok: 429 na tentativa ${tentativa}, com Retry-After: ${retry}"
echo "smoke-prod OK"
