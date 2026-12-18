#!/usr/bin/env bash
# Faz os próximos filmes irem para o HD externo (/mnt/hd), com os programas em Docker (/srv/homelab).
#   1. Liga o HD aos containers radarr, sonarr, qbittorrent, bazarr e jellyfin: lá dentro ele aparece em /hd.
#      Isso fica num arquivo à parte (docker-compose.override.yml), sem mexer no arquivo principal.
#   2. qBittorrent baixa em /hd/downloads (incompletos em /hd/incomplete).
#   3. Radarr e Seerr guardam os filmes novos em /hd/movies; o Jellyfin passa a mostrar essa pasta.
# Os filmes e séries que já estão no notebook ficam onde estão.
#
# Uso:
#   curl -fsSL https://raw.githubusercontent.com/cusinato-math/cusinato-math.github.io/main/servidor/hd-externo.sh -o hd.sh && sudo bash hd.sh
# Para desfazer a parte do Docker: apague o arquivo .override criado e rode "sudo docker compose up -d" em /srv/homelab.
set -uo pipefail

HD=${CUSIFLIX_HD:-/mnt/hd}     # no notebook
IN=/hd                          # dentro dos containers
MOVIES=$IN/movies
DOWNLOADS=$IN/downloads
INCOMPLETE=$IN/incomplete
CONTAINERS="radarr sonarr qbittorrent bazarr jellyfin"
ENV_FILE=${CUSIFLIX_ENV:-/etc/caddy/cusiflix.env}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
FALHAS=0

ok() { printf '  ✓ %s\n' "$*"; }
falha() { printf '  ✗ %s\n' "$*"; FALHAS=$((FALHAS + 1)); }
pare() { printf '  ✗ %s\n\nNada mais foi alterado. Me mande o que apareceu acima.\n' "$*"; exit 1; }
json() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print($2)" "$1"; }
label() { docker inspect -f "{{index .Config.Labels \"$2\"}}" "$1" 2>/dev/null; }
# Porta do notebook que leva à porta $2 do container $1 (com rede "host", é a mesma).
hostport() { local p; p=$(docker port "$1" "$2/tcp" 2>/dev/null | head -n1 | sed 's/.*://'); echo "${p:-$2}"; }
esperar() { # esperar URL: até 2 minutos para o programa voltar
  for _ in $(seq 60); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$1")" != 000 ] && return 0
    sleep 2
  done
  return 1
}

[ "$(id -u)" = 0 ] || { echo "Rode com sudo: sudo bash $0"; exit 1; }
mountpoint -q "$HD" || { echo "O HD não está montado em $HD. Nada foi alterado."; exit 1; }
mkdir -p "$HD/movies" "$HD/downloads" "$HD/incomplete"

# ---------- 1. Docker: ligar o HD aos containers ----------
echo "Docker"
SERVICES=""
for c in $CONTAINERS; do
  docker inspect "$c" >/dev/null 2>&1 || pare "não achei o container $c"
  SERVICES="$SERVICES $(label "$c" com.docker.compose.service)"
done
PROJECT=$(label radarr com.docker.compose.project)
WORKDIR=$(label radarr com.docker.compose.project.working_dir)
FILES=$(label radarr com.docker.compose.project.config_files)
[ -n "$PROJECT" ] && [ -n "$FILES" ] || pare "os containers não foram criados pelo docker compose"
MAIN=${FILES%%,*}
case "$MAIN" in
  *.yaml) OVERRIDE="${MAIN%.yaml}.override.yaml" ;;
  *.yml) OVERRIDE="${MAIN%.yml}.override.yml" ;;
  *) pare "arquivo do compose com nome inesperado: $MAIN" ;;
esac
COMPOSE=(docker compose -p "$PROJECT" --project-directory "$WORKDIR")
IFS=',' read -ra LIST <<< "$FILES"
for f in "${LIST[@]}"; do [ "$f" = "$OVERRIDE" ] || COMPOSE+=(-f "$f"); done
COMPOSE+=(-f "$OVERRIDE")

if [ -e "$OVERRIDE" ] && ! grep -q "hd-externo.sh" "$OVERRIDE"; then
  pare "já existe $OVERRIDE, feito por outra pessoa ou programa; me mande o conteúdo dele"
fi
{
  echo "# HD externo ($HD) dentro dos programas, em $IN. Criado por hd-externo.sh."
  echo "services:"
  for s in $SERVICES; do
    printf '  %s:\n    volumes:\n      - %s:%s\n' "$s" "$HD" "$IN"
  done
} > "$TMP/override"
# Confere com o docker compose antes de trocar o arquivo de verdade.
cp "$TMP/override" "$OVERRIDE.novo"
TEST=("${COMPOSE[@]}")
TEST[${#TEST[@]}-1]="$OVERRIDE.novo"
if ! "${TEST[@]}" config -q 2>"$TMP/err"; then
  rm -f "$OVERRIDE.novo"
  pare "o docker compose não aceitou a configuração: $(head -c 300 "$TMP/err")"
fi
mv "$OVERRIDE.novo" "$OVERRIDE"
ok "HD ligado em $IN para:$SERVICES ($OVERRIDE)"

# Na hora de ligar o notebook, o Docker espera o HD montar (se o HD não estiver lá, sobe assim mesmo).
mkdir -p /etc/systemd/system/docker.service.d
printf '[Unit]\nWants=%s\nAfter=%s\n' "$(systemd-escape -p --suffix=mount "$HD")" "$(systemd-escape -p --suffix=mount "$HD")" \
  > /etc/systemd/system/docker.service.d/hd-externo.conf
systemctl daemon-reload 2>/dev/null || true
ok "o Docker espera o HD montar quando o notebook liga"

echo "  reiniciando os programas (os torrents continuam depois)…"
"${COMPOSE[@]}" up -d $SERVICES >"$TMP/up" 2>&1 || pare "o docker compose falhou: $(tail -c 400 "$TMP/up")"
for c in $CONTAINERS; do
  docker exec "$c" test -d "$MOVIES" 2>/dev/null || pare "o container $c ainda não enxerga $MOVIES"
done
ok "todos enxergam o HD"

# ---------- endereços e chaves ----------
RCONF=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/config"}}{{.Source}}{{end}}{{end}}' radarr)/config.xml
RKEY=$(sed -n 's:.*<ApiKey>\(.*\)</ApiKey>.*:\1:p' "$RCONF" 2>/dev/null | head -n1)
RBASE=$(sed -n 's:.*<UrlBase>\(.*\)</UrlBase>.*:\1:p' "$RCONF" 2>/dev/null | head -n1)
RADARR="http://127.0.0.1:$(hostport radarr 7878)${RBASE%/}"
QCPORT=$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' qbittorrent | sed -n 's/^WEBUI_PORT=//p' | head -n1)
QB="http://127.0.0.1:$(hostport qbittorrent "${QCPORT:-8080}")"
JF="http://127.0.0.1:$(hostport jellyfin 8096)"
SEERR="http://127.0.0.1:$(hostport seerr 5055)"
KEY=$(sed -n 's/^SEERR_API_KEY=//p' "$ENV_FILE" 2>/dev/null | head -n1)
radarr() { curl -sS -o "$TMP/out" -w '%{http_code}' -H "X-Api-Key: $RKEY" -H 'Content-Type: application/json' "$@"; }
seerr() { curl -sS -o "$TMP/out" -w '%{http_code}' -H "X-Api-Key: $KEY" -H 'Content-Type: application/json' "$@"; }
esperar "$RADARR/ping"; esperar "$QB/"; esperar "$JF/System/Info/Public"; esperar "$SEERR/api/v1/status"

# ---------- 2. qBittorrent ----------
echo "qBittorrent"
QBUSER=admin; CAT=radarr
if [ "$(radarr "$RADARR/api/v3/downloadclient")" = 200 ]; then
  python3 - "$TMP/out" > "$TMP/qb.txt" <<'PY'
import json, sys
clients = [c for c in json.load(open(sys.argv[1])) if c.get("implementation") == "QBittorrent"]
clients.sort(key=lambda c: not c.get("enable"))
if clients:
    f = {x["name"]: x.get("value") for x in clients[0].get("fields", [])}
    print(f.get("username") or "admin")
    print(f.get("movieCategory") or "")
PY
  [ -s "$TMP/qb.txt" ] && { QBUSER=$(sed -n 1p "$TMP/qb.txt"); CAT=$(sed -n 2p "$TMP/qb.txt"); }
fi
JAR="$TMP/qb-cookie"
qb() { curl -sS -o "$TMP/out" -w '%{http_code}' -b "$JAR" -c "$JAR" -H "Referer: $QB" "$@"; }
code=$(qb "$QB/api/v2/app/version")
if [ "$code" = 403 ] || [ "$code" = 401 ]; then
  read -rsp "  Senha do qBittorrent (usuário $QBUSER): " QBPASS </dev/tty; echo
  qb --data-urlencode "username=$QBUSER" --data-urlencode "password=$QBPASS" "$QB/api/v2/auth/login" >/dev/null
  unset QBPASS
  code=$(qb "$QB/api/v2/app/version")
fi
if [ "$code" != 200 ]; then
  falha "não consegui entrar no qBittorrent em $QB (senha errada?). Mude à mão: Opções → Downloads → $DOWNLOADS e $INCOMPLETE"
else
  prefs="{\"save_path\": \"$DOWNLOADS\", \"temp_path_enabled\": true, \"temp_path\": \"$INCOMPLETE\"}"
  code=$(qb --data-urlencode "json=$prefs" "$QB/api/v2/app/setPreferences")
  if [ "$code" = 200 ]; then ok "downloads em $DOWNLOADS, incompletos em $INCOMPLETE"
  else falha "o qBittorrent recusou as pastas (HTTP $code)"; fi
  if [ -n "$CAT" ] && [ "$(qb "$QB/api/v2/torrents/categories")" = 200 ]; then
    old=$(json "$TMP/out" "(d.get('$CAT') or {}).get('savePath', '')")
    if [ -n "$old" ] && [ "${old#"$IN"}" = "$old" ]; then
      code=$(qb --data-urlencode "category=$CAT" --data-urlencode "savePath=$DOWNLOADS/$CAT" "$QB/api/v2/torrents/editCategory")
      if [ "$code" = 200 ]; then ok "categoria \"$CAT\" agora salva em $DOWNLOADS/$CAT"
      else falha "não consegui mudar a pasta da categoria \"$CAT\" (HTTP $code)"; fi
    fi
  fi
fi

# ---------- 3. Radarr ----------
echo "Radarr"
code=$(radarr "$RADARR/api/v3/rootfolder")
if [ -z "$RKEY" ] || [ "$code" != 200 ]; then
  falha "não consegui falar com o Radarr em $RADARR (HTTP $code)"
elif [ "$(json "$TMP/out" "any(f.get('path','').rstrip('/') == '$MOVIES' for f in d)")" = True ]; then
  ok "pasta $MOVIES já estava no Radarr"
else
  code=$(radarr -X POST --data "{\"path\": \"$MOVIES\"}" "$RADARR/api/v3/rootfolder")
  if [ "$code" = 201 ] || [ "$code" = 200 ]; then ok "pasta $MOVIES adicionada ao Radarr"
  else falha "o Radarr recusou $MOVIES (HTTP $code): $(head -c 300 "$TMP/out")"; fi
fi

# ---------- Seerr: pedidos novos vão para o HD ----------
echo "Seerr"
if [ -z "$KEY" ] || [ "$(seerr "$SEERR/api/v1/settings/radarr")" != 200 ]; then
  falha "não consegui falar com o Seerr em $SEERR"
else
  python3 - "$TMP/out" "$MOVIES" "$TMP/seerr-new.json" > "$TMP/seerr-id" <<'PY'
import json, sys
servers = json.load(open(sys.argv[1]))
pick = [s for s in servers if s.get("isDefault") and not s.get("is4k")] or [s for s in servers if not s.get("is4k")] or servers
if pick:
    server = dict(pick[0])
    print(server.pop("id"))  # o id vai no endereço; no corpo o Seerr recusa
    server["activeDirectory"] = sys.argv[2]
    json.dump(server, open(sys.argv[3], "w"))
PY
  if [ ! -s "$TMP/seerr-new.json" ]; then
    falha "o Seerr não tem nenhum Radarr configurado"
  else
    RID=$(cat "$TMP/seerr-id")
    code=$(seerr -X PUT --data @"$TMP/seerr-new.json" "$SEERR/api/v1/settings/radarr/$RID")
    if [ "$code" = 200 ]; then ok "pedidos novos vão para $MOVIES"
    else falha "o Seerr recusou a mudança (HTTP $code): $(head -c 300 "$TMP/out")"; fi
  fi
fi

# ---------- Jellyfin ----------
echo "Jellyfin"
JKEY=""
[ -n "$KEY" ] && [ "$(seerr "$SEERR/api/v1/settings/jellyfin")" = 200 ] && JKEY=$(json "$TMP/out" 'd.get("apiKey") or ""')
if [ -z "$JKEY" ]; then
  read -rp "  Usuário administrador do Jellyfin: " JUSER </dev/tty
  read -rsp "  Senha do Jellyfin: " JPASS </dev/tty; echo
  python3 -c 'import json,sys; print(json.dumps({"Username": sys.argv[1], "Pw": sys.argv[2]}))' "$JUSER" "$JPASS" > "$TMP/jf-login.json"
  unset JPASS
  curl -sS -o "$TMP/out" -H 'Content-Type: application/json' \
    -H 'Authorization: MediaBrowser Client="hd-externo", Device="notebook", DeviceId="hd-externo", Version="1"' \
    --data @"$TMP/jf-login.json" "$JF/Users/AuthenticateByName"
  rm -f "$TMP/jf-login.json"
  JKEY=$(json "$TMP/out" 'd.get("AccessToken", "")' 2>/dev/null || true)
fi
jf() { curl -sS -o "$TMP/out" -w '%{http_code}' -H "Authorization: MediaBrowser Token=\"$JKEY\"" -H 'Content-Type: application/json' "$@"; }
code=$(jf "$JF/Library/VirtualFolders")
if [ -z "$JKEY" ] || [ "$code" != 200 ]; then
  falha "não consegui entrar no Jellyfin em $JF (HTTP $code)"
else
  LIB=$(json "$TMP/out" "next((f['Name'] for f in d if (f.get('CollectionType') or '').lower() == 'movies'), '')")
  HAS=$(json "$TMP/out" "any(l.rstrip('/') == '$MOVIES' for f in d for l in (f.get('Locations') or []))")
  if [ -z "$LIB" ]; then
    falha "não achei uma biblioteca de filmes no Jellyfin"
  elif [ "$HAS" = True ]; then
    ok "pasta $MOVIES já estava na biblioteca \"$LIB\""
  else
    python3 -c 'import json,sys; print(json.dumps({"Name": sys.argv[1], "PathInfo": {"Path": sys.argv[2]}}))' "$LIB" "$MOVIES" > "$TMP/jf-path.json"
    code=$(jf -X POST --data @"$TMP/jf-path.json" "$JF/Library/VirtualFolders/Paths?refreshLibrary=true")
    if [ "$code" = 204 ] || [ "$code" = 200 ]; then ok "pasta $MOVIES adicionada à biblioteca \"$LIB\""
    else falha "o Jellyfin recusou a pasta (HTTP $code): $(head -c 300 "$TMP/out")"; fi
  fi
fi

echo
if [ "$FALHAS" = 0 ]; then
  echo "Pronto: os próximos filmes vão para o HD."
else
  echo "Terminou com $FALHAS problema(s). Me mande o que apareceu acima."
fi
