#!/usr/bin/env bash
# Smoke test da subida do GameBug: espera a API ficar saudável e confere o site e o Swagger.
set -euo pipefail

# 127.0.0.1, não "localhost": no Windows, localhost pode resolver para ::1 e cair em
# outro processo escutando na mesma porta em IPv6.
BASE="${SMOKE_BASE_URL:-http://127.0.0.1:${WEB_PORT:-8180}}"

# Lê do JSON da entrada padrão o valor de uma expressão sobre `j` (ex.: 'j.total'), com o Node do projeto:
# não depende da ordem das chaves nem da formatação da resposta.
json() {
  node -e '
    let t = "";
    process.stdin.on("data", (d) => (t += d)).on("end", () => {
      const v = new Function("j", "return (" + process.argv[1] + ");")(JSON.parse(t));
      process.stdout.write(String(v));
    });' "$1"
}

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

# Sem keep-alive em nenhuma rota: numa conexão reaproveitada (inclusive a de um arquivo estático), o navegador
# reenviaria calado o POST da queda de conexão.
for rota in /api/health / /index.html; do
  if ! curl -sS -m 5 -o /dev/null -D - "${BASE}${rota}" | grep -qi '^connection: close'; then
    echo "FALHOU: ${rota} deveria responder com Connection: close"
    exit 1
  fi
done

# Cabeçalhos de segurança das páginas do site (a API tem os dela, do helmet): CSP sem script de fora nem inline,
# e recursos do navegador que o site não usa desligados.
for rota in / /jogos /admin; do
  cabecalhos=$(curl -sS -m 5 -o /dev/null -D - "${BASE}${rota}")
  for esperado in "^content-security-policy: default-src 'self'; script-src 'self';" \
    "^content-security-policy: .*frame-ancestors 'self'" "^content-security-policy: .*object-src 'none'" \
    "^permissions-policy: camera=(), microphone=(), geolocation=()"; do
    if ! grep -qi "$esperado" <<<"$cabecalhos"; then
      echo "FALHOU: ${rota} sem o cabeçalho ${esperado}"
      exit 1
    fi
  done
done

# Login do qa_user e /api/auth/me com o token.
login=$(curl -fsS -m 5 -H 'content-type: application/json' \
  -d '{"usuario":"qa_user","senha":"'"${TEST_USERS_PASSWORD:-gamebug123}"'"}' "${BASE}/api/auth/login") || {
  echo "FALHOU: login do qa_user não respondeu 200"
  exit 1
}
token=$(json 'j.access_token ?? ""' <<<"$login")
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
if [ "$(json 'j.comprados.length + "," + j.alugados.length' <<<"$library")" != "2,2" ]; then
  echo "FALHOU: /api/library do qa_user não tem 2 comprados e 2 alugados"
  exit 1
fi

# Catálogo: os 40 jogos fixos foram carregados.
games=$(curl -fsS -m 5 "${BASE}/api/games") || {
  echo "FALHOU: /api/games não respondeu 200"
  exit 1
}
if [ "$(json 'j.total' <<<"$games")" != "40" ]; then
  echo "FALHOU: /api/games não tem total 40"
  exit 1
fi

# Planos: Básico e Premium.
plans=$(curl -fsS -m 5 -H "Authorization: Bearer ${token}" "${BASE}/api/plans") || {
  echo "FALHOU: /api/plans não respondeu 200 com o token"
  exit 1
}
if [ "$(json 'j.map((p) => p.id).sort().join(",")' <<<"$plans")" != "basico,premium" ]; then
  echo "FALHOU: /api/plans não tem os 2 planos"
  exit 1
fi

# Assinatura: o qa_user nunca assinou (404).
status=$(curl -s -m 5 -o /dev/null -w '%{http_code}' -H "Authorization: Bearer ${token}" "${BASE}/api/subscription")
if [ "$status" != "404" ]; then
  echo "FALHOU: /api/subscription do qa_user deveria dar 404 (deu ${status})"
  exit 1
fi

# Perfil: o nome de exibição do qa_user começa igual ao nome de usuário.
profile=$(curl -fsS -m 5 -H "Authorization: Bearer ${token}" "${BASE}/api/profile") || {
  echo "FALHOU: /api/profile não respondeu 200 com o token"
  exit 1
}
if [ "$(json 'j.nome_exibicao' <<<"$profile")" != "qa_user" ]; then
  echo "FALHOU: /api/profile do qa_user sem nome_exibicao qa_user"
  exit 1
fi

# Minijogo estático do player.
status=$(curl -s -m 5 -o /dev/null -w '%{http_code}' "${BASE}/player/index.html")
if [ "$status" != "200" ]; then
  echo "FALHOU: /player/index.html deveria dar 200 (deu ${status})"
  exit 1
fi

# Envio de 6 MB pelo nginx: passa do limite de 1 MB do avatar (422), mas não do teto do nginx (11m).
# Um 413 aqui significaria que o client_max_body_size do nginx voltou a ser pequeno.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
head -c 6291456 /dev/zero >"$tmp/grande.png"
# cd para o diretório temporário e caminho relativo: o curl do Windows não entende /tmp do Git Bash.
status=$(cd "$tmp" && curl -s -m 30 -o /dev/null -w '%{http_code}' -H "Authorization: Bearer ${token}"   -F "arquivo=@grande.png;type=image/png" "${BASE}/api/profile/avatar") || status="erro do curl ($?)"
if [ "$status" != "422" ]; then
  echo "FALHOU: avatar de 6 MB deveria dar 422 pelo nginx (deu ${status})"
  exit 1
fi

# Envio de 12 MB: passa do client_max_body_size (11m), então o nginx responde o 413. Tem de vir em
# Problem Details (application/problem+json) com a mensagem do limite, como o 413 da API, e não em HTML.
head -c 12582912 /dev/zero >"$tmp/enorme.png"
resposta=$(cd "$tmp" && curl -s -m 60 -D - -H "Authorization: Bearer ${token}" -F "arquivo=@enorme.png;type=image/png" "${BASE}/api/profile/avatar") || resposta="erro do curl ($?)"
if ! grep -qi '^HTTP/[0-9.]* 413' <<<"$resposta" ||
  ! grep -qi '^content-type: application/problem+json' <<<"$resposta" ||
  ! grep -q 'O arquivo passa do limite de envio (10 MB).' <<<"$resposta"; then
  echo "FALHOU: avatar de 12 MB deveria dar 413 em Problem Details pelo nginx"
  echo "$resposta" | head -20
  exit 1
fi

echo "smoke OK"
