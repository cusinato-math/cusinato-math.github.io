#!/usr/bin/env bash
# cusiflix: liga a ponte entre a internet (Tailscale Funnel), o Jellyfin e o Seerr.
#
#   curl -fsSL https://raw.githubusercontent.com/cusinato-math/cusinato-math.github.io/main/servidor/instalar.sh -o instalar.sh
#   sudo bash instalar.sh
#
# Rodar de novo é seguro. Para trocar a chave do Seerr: sudo bash instalar.sh --nova-chave
# Para desfazer: sudo tailscale funnel reset && sudo tailscale funnel --bg 8096
set -euo pipefail

RAW=https://raw.githubusercontent.com/cusinato-math/cusinato-math.github.io/main/servidor
ENV_FILE=/etc/caddy/cusiflix.env

fail() { echo; echo "✗ $*"; exit 1; }
step() { echo; echo "== $*"; }

[ "$(id -u)" -eq 0 ] || fail "Rode com sudo: sudo bash instalar.sh"
command -v tailscale >/dev/null || fail "O Tailscale não está instalado."

step "1/5 Conferindo o Jellyfin e o Seerr"
curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:8096/System/Info/Public || fail "O Jellyfin não respondeu na porta 8096."
curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:5055/api/v1/status || fail "O Seerr não respondeu na porta 5055."
echo "ok"

step "2/5 Instalando o Caddy"
if command -v caddy >/dev/null; then
  echo "já instalado ($(caddy version | cut -d' ' -f1))"
else
  apt-get update -qq
  apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https curl gnupg >/dev/null
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq
  apt-get install -y -qq caddy >/dev/null
  echo "instalado ($(caddy version | cut -d' ' -f1))"
fi

step "3/5 Guardando a chave do Seerr"
if [ ! -s "$ENV_FILE" ] || [ "${1:-}" = "--nova-chave" ]; then
  echo "Abra o Seerr, vá em Configurações → Geral e copie a Chave de API."
  read -rsp "Cole a chave aqui e aperte Enter (ela não aparece na tela): " KEY </dev/tty
  echo
  KEY=$(printf '%s' "$KEY" | tr -d '[:space:]')
  [ -n "$KEY" ] || fail "A chave veio vazia."
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H "X-Api-Key: $KEY" http://127.0.0.1:5055/api/v1/auth/me)
  [ "$code" = 200 ] || fail "O Seerr recusou essa chave (resposta $code). Copie de novo e rode outra vez."
  mkdir -p /etc/caddy
  ( umask 077; printf 'SEERR_API_KEY=%s\n' "$KEY" > "$ENV_FILE" )
  unset KEY
  echo "chave aceita e guardada em $ENV_FILE (só o root lê)"
else
  echo "já guardada (para trocar: sudo bash instalar.sh --nova-chave)"
fi
mkdir -p /etc/systemd/system/caddy.service.d
printf '[Service]\nEnvironmentFile=%s\n' "$ENV_FILE" > /etc/systemd/system/caddy.service.d/cusiflix.conf

step "4/5 Configurando o Caddy"
if [ -f /etc/caddy/Caddyfile ] && [ ! -f /etc/caddy/Caddyfile.antes-do-cusiflix ]; then
  cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.antes-do-cusiflix
fi
curl -fsSL "$RAW/Caddyfile" -o /etc/caddy/Caddyfile.novo
caddy validate --config /etc/caddy/Caddyfile.novo --adapter caddyfile >/dev/null 2>&1 || fail "O Caddyfile baixado não passou na verificação."
mv /etc/caddy/Caddyfile.novo /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable --now caddy >/dev/null 2>&1
systemctl restart caddy
for _ in 1 2 3 4 5 6 7 8 9 10; do
  curl -fs -o /dev/null --max-time 2 http://127.0.0.1:8090/System/Info/Public && break
  sleep 1
done
curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:8090/System/Info/Public || fail "O Caddy não subiu. Veja: sudo journalctl -u caddy -n 30"
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:8090/seerr/api/v1/search?query=teste")
[ "$code" = 401 ] || fail "A rota do Seerr deveria pedir login (veio $code)."
echo "ok: Jellyfin passa direto e o Seerr pede login"

step "5/5 Apontando o endereço público para o Caddy"
tailscale funnel reset >/dev/null 2>&1 || true
tailscale funnel --bg 8090
echo
echo "✓ Pronto! Abra https://cusinato.mat.br/cusiflix/"
