#!/usr/bin/env bash
# Faz os próximos filmes irem para o HD externo (/mnt/hd):
#   qBittorrent baixa em /mnt/hd/downloads (incompletos em /mnt/hd/incomplete),
#   Radarr e Seerr guardam os filmes em /mnt/hd/movies,
#   o Jellyfin passa a mostrar /mnt/hd/movies na biblioteca de filmes.
# Os filmes que já estão no notebook ficam onde estão.
#
# Uso:
#   curl -fsSL https://raw.githubusercontent.com/cusinato-math/cusinato-math.github.io/main/servidor/hd-externo.sh -o hd.sh && sudo bash hd.sh
set -uo pipefail

HD=${CUSIFLIX_HD:-/mnt/hd}
MOVIES=$HD/movies
DOWNLOADS=$HD/downloads
INCOMPLETE=$HD/incomplete
SEERR=${CUSIFLIX_SEERR:-http://127.0.0.1:5055}
ENV_FILE=${CUSIFLIX_ENV:-/etc/caddy/cusiflix.env}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
FALHAS=0

ok() { printf '  ✓ %s\n' "$*"; }
falha() { printf '  ✗ %s\n' "$*"; FALHAS=$((FALHAS + 1)); }
# Lê um campo de um JSON: json ARQUIVO 'expressão python sobre d'
json() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print($2)" "$1"; }

[ "$(id -u)" = 0 ] || { echo "Rode com sudo: sudo bash $0"; exit 1; }
mountpoint -q "$HD" || { echo "O HD não está montado em $HD. Nada foi alterado."; exit 1; }
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}} {{.Image}}' 2>/dev/null | grep -Eiq 'qbit|radarr|seerr|jellyfin'; then
  echo "Algum dos programas roda em Docker: lá dentro a pasta $HD não existe. Nada foi alterado."
  echo "Me avise que eu ajusto o script."
  exit 1
fi
mkdir -p "$MOVIES" "$DOWNLOADS" "$INCOMPLETE"

KEY=$(sed -n 's/^SEERR_API_KEY=//p' "$ENV_FILE" 2>/dev/null | head -n1)
[ -n "$KEY" ] || { echo "Não achei a chave do Seerr em $ENV_FILE. Nada foi alterado."; exit 1; }
seerr() { curl -sS -o "$TMP/out" -w '%{http_code}' -H "X-Api-Key: $KEY" -H 'Content-Type: application/json' "$@"; }

# ---------- Radarr (endereço e chave vêm das configurações do Seerr) ----------
echo "Radarr"
code=$(seerr "$SEERR/api/v1/settings/radarr")
if [ "$code" != 200 ]; then
  falha "o Seerr não respondeu (HTTP $code); confira se ele está ligado"
  exit 1
fi
cp "$TMP/out" "$TMP/radarr-servers.json"
python3 - "$TMP/radarr-servers.json" "$TMP/radarr.json" <<'PY'
import json, sys
servers = json.load(open(sys.argv[1]))
pick = [s for s in servers if s.get("isDefault") and not s.get("is4k")] or [s for s in servers if not s.get("is4k")] or servers
json.dump(pick[0] if pick else {}, open(sys.argv[2], "w"))
PY
RID=$(json "$TMP/radarr.json" 'd.get("id", "")')
[ -n "$RID" ] || { falha "o Seerr não tem nenhum Radarr configurado"; exit 1; }
RADARR=$(json "$TMP/radarr.json" '("https" if d.get("useSsl") else "http") + "://" + d["hostname"] + ":" + str(d["port"]) + (d.get("baseUrl") or "").rstrip("/")')
RKEY=$(json "$TMP/radarr.json" 'd["apiKey"]')
radarr() { curl -sS -o "$TMP/out" -w '%{http_code}' -H "X-Api-Key: $RKEY" -H 'Content-Type: application/json' "$@"; }

code=$(radarr "$RADARR/api/v3/rootfolder")
if [ "$code" != 200 ]; then
  falha "o Radarr não respondeu em $RADARR (HTTP $code)"
elif [ "$(json "$TMP/out" "any(f.get('path','').rstrip('/') == '$MOVIES' for f in d)")" = True ]; then
  ok "pasta $MOVIES já estava no Radarr"
else
  code=$(radarr -X POST --data "{\"path\": \"$MOVIES\"}" "$RADARR/api/v3/rootfolder")
  if [ "$code" = 201 ] || [ "$code" = 200 ]; then ok "pasta $MOVIES adicionada ao Radarr"
  else falha "o Radarr recusou $MOVIES (HTTP $code): $(head -c 300 "$TMP/out")"; fi
fi

# ---------- Seerr: pedidos novos vão para o HD ----------
echo "Seerr"
python3 - "$TMP/radarr.json" "$MOVIES" > "$TMP/radarr-new.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
d["activeDirectory"] = sys.argv[2]
print(json.dumps(d))
PY
code=$(seerr -X PUT --data @"$TMP/radarr-new.json" "$SEERR/api/v1/settings/radarr/$RID")
if [ "$code" = 200 ]; then ok "pedidos novos vão para $MOVIES"
else falha "o Seerr recusou a mudança (HTTP $code): $(head -c 300 "$TMP/out")"; fi

# ---------- qBittorrent (endereço vem do Radarr) ----------
echo "qBittorrent"
QB=http://127.0.0.1:8080
QBUSER=admin
CAT=radarr
if [ "$(radarr "$RADARR/api/v3/downloadclient")" = 200 ]; then
  python3 - "$TMP/out" > "$TMP/qb.txt" <<'PY'
import json, sys
clients = [c for c in json.load(open(sys.argv[1])) if c.get("implementation") == "QBittorrent"]
clients.sort(key=lambda c: not c.get("enable"))
if clients:
    f = {x["name"]: x.get("value") for x in clients[0].get("fields", [])}
    scheme = "https" if f.get("useSsl") else "http"
    print(f"{scheme}://{f.get('host') or '127.0.0.1'}:{f.get('port') or 8080}{(f.get('urlBase') or '').rstrip('/')}")
    print(f.get("username") or "admin")
    print(f.get("movieCategory") or "")
PY
  if [ -s "$TMP/qb.txt" ]; then
    QB=$(sed -n 1p "$TMP/qb.txt"); QBUSER=$(sed -n 2p "$TMP/qb.txt"); CAT=$(sed -n 3p "$TMP/qb.txt")
  fi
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
  falha "não consegui entrar no qBittorrent em $QB (senha errada ou desligado)"
else
  prefs="{\"save_path\": \"$DOWNLOADS\", \"temp_path_enabled\": true, \"temp_path\": \"$INCOMPLETE\"}"
  code=$(qb --data-urlencode "json=$prefs" "$QB/api/v2/app/setPreferences")
  if [ "$code" = 200 ]; then ok "downloads em $DOWNLOADS, incompletos em $INCOMPLETE"
  else falha "o qBittorrent recusou as pastas (HTTP $code)"; fi
  # Se a categoria do Radarr tinha pasta própria fora do HD, passa para o HD também.
  if [ -n "$CAT" ] && [ "$(qb "$QB/api/v2/torrents/categories")" = 200 ]; then
    old=$(json "$TMP/out" "(d.get('$CAT') or {}).get('savePath', '')")
    if [ -n "$old" ] && [ "${old#"$HD"}" = "$old" ]; then
      code=$(qb --data-urlencode "category=$CAT" --data-urlencode "savePath=$DOWNLOADS/$CAT" "$QB/api/v2/torrents/editCategory")
      if [ "$code" = 200 ]; then ok "categoria \"$CAT\" agora salva em $DOWNLOADS/$CAT"
      else falha "não consegui mudar a pasta da categoria \"$CAT\" (HTTP $code)"; fi
    fi
  fi
fi

# ---------- Jellyfin (endereço e chave vêm do Seerr) ----------
echo "Jellyfin"
if [ "$(seerr "$SEERR/api/v1/settings/jellyfin")" != 200 ]; then
  falha "o Seerr não passou os dados do Jellyfin"
else
  cp "$TMP/out" "$TMP/jf.json"
  JF=$(json "$TMP/jf.json" '("https" if d.get("useSsl") else "http") + "://" + (d.get("ip") or "127.0.0.1") + ":" + str(d.get("port") or 8096) + (d.get("urlBase") or "").rstrip("/")')
  JKEY=$(json "$TMP/jf.json" 'd.get("apiKey") or ""')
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
fi

echo
if [ "$FALHAS" = 0 ]; then
  echo "Pronto: os próximos filmes vão para o HD."
else
  echo "Terminou com $FALHAS problema(s). Me mande o que apareceu acima."
fi
