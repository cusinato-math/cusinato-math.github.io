#!/usr/bin/env python3
"""Arruma nomes de filmes copiados à mão para o formato que o Jellyfin reconhece: "Título (Ano)".

Exemplos:
  "Carlos Reichenbach - Alma Corsária (1993) [DVDRip]"  ->  "Alma Corsária (1993)"
  "(1987) - Anjos da Noite [DVDRip]"                    ->  "Anjos da Noite (1987)"
  "Ana Julia Travia - Outras (2017) [720p].mkv"         ->  pasta "Outras (2017)" com "Outras (2017).mkv"

Olha as pastas de filmes do servidor e não mexe no que o Radarr cuida (o Radarr perderia o arquivo).
Sem opções, só mostra o que faria. Para fazer de verdade:  sudo python3 renomear-filmes.py --aplicar
"""
import json
import os
import re
import sys
import urllib.request

ROOTS = ["/srv/media/movies", "/mnt/hd/movies"]
# Caminhos dentro dos containers -> no notebook (o Radarr guarda os de dentro).
CONTAINER = {"/data": "/srv/media", "/hd": "/mnt/hd"}
VIDEO = {".mkv", ".mp4", ".avi", ".m4v", ".mov", ".wmv", ".mpg", ".mpeg", ".ts", ".webm", ".divx"}
EXTRA = {".srt", ".ass", ".ssa", ".sub", ".idx", ".vtt", ".nfo"}
TAGS = re.compile(r"\b(dvdrip|bdrip|brrip|bluray|blu-ray|web-?dl|webrip|hdtv|hdrip|dvdscr|xvid|divx|x264|x265|h\.?264|h\.?265|hevc|aac|ac3|dts|dual|nacional|legendado|dublado|remux|\d{3,4}p)\b", re.I)
YEAR = re.compile(r"\((19\d\d|20\d\d)\)|\b(19\d\d|20\d\d)\b")


def clean(text):
    text = re.sub(r"\[[^\]]*\]|\{[^}]*\}", " ", text)
    text = TAGS.sub(" ", text)
    text = re.sub(r"[()]\s*[()]", " ", text)
    return re.sub(r"\s+", " ", text).strip(" -_.")


def proper_name(raw):
    """Devolve (título, ano) a partir de um nome bagunçado; ano pode ser None."""
    name = raw
    if " " not in name and ("." in name or "_" in name):
        name = re.sub(r"[._]", " ", name)
    parts = [p.strip() for p in re.split(r"\s+-\s+", name) if p.strip()]
    year = None
    title = None
    for i, part in enumerate(parts):
        m = YEAR.search(part)
        if not m:
            continue
        year = m.group(1) or m.group(2)
        before = clean(part[:m.start()])
        if before:
            title = before
        elif i + 1 < len(parts):  # "(1987) - Anjos da Noite"
            title = clean(parts[i + 1])
        elif i > 0:
            title = clean(parts[i - 1])
        break
    if not title:
        title = clean(parts[-1] if parts else name)
        if year:
            title = clean(YEAR.sub(" ", title))
    title = re.sub(r'[:*?"<>|\\/]', " ", title)
    title = re.sub(r"\s+", " ", title).strip(" .")
    return title, year


def radarr_folders():
    """Pastas que o Radarr já cuida (para não mexer nelas)."""
    try:
        conf = open("/srv/homelab/radarr/config/config.xml").read()
        key = re.search(r"<ApiKey>(.*?)</ApiKey>", conf).group(1)
        req = urllib.request.Request("http://127.0.0.1:7878/api/v3/movie", headers={"X-Api-Key": key})
        movies = json.load(urllib.request.urlopen(req, timeout=15))
    except Exception as error:
        sys.exit(f"Não consegui perguntar ao Radarr quais pastas são dele ({error}). Rode com sudo. Nada foi alterado.")
    out = set()
    for m in movies:
        path = (m.get("path") or "").rstrip("/")
        for inside, host in CONTAINER.items():
            if path == inside or path.startswith(inside + "/"):
                path = host + path[len(inside):]
        out.add(os.path.realpath(path))
    return out


def plan():
    managed = radarr_folders()
    moves, untouched, skipped = [], 0, []
    for root in ROOTS:
        if not os.path.isdir(root):
            continue
        for entry in sorted(os.listdir(root)):
            full = os.path.join(root, entry)
            if os.path.realpath(full) in managed:
                untouched += 1
                continue
            is_dir = os.path.isdir(full)
            base, ext = (entry, "") if is_dir else os.path.splitext(entry)
            if not is_dir and ext.lower() not in VIDEO:
                continue
            title, year = proper_name(base)
            new = f"{title} ({year})" if year else title
            if not title:
                skipped.append((full, "não entendi o nome"))
                continue
            if is_dir and new == entry:
                untouched += 1
                continue
            target = os.path.join(root, new)
            if os.path.exists(target) and os.path.realpath(target) != os.path.realpath(full):
                skipped.append((full, f"já existe {new}"))
                continue
            moves.append((full, target, is_dir, ext, year is None))
    return moves, untouched, skipped


def apply(moves):
    for full, target, is_dir, ext, _ in moves:
        new = os.path.basename(target)
        if is_dir:
            os.rename(full, target)
            files = os.listdir(target)
            videos = sorted((f for f in files if os.path.splitext(f)[1].lower() in VIDEO),
                            key=lambda f: os.path.getsize(os.path.join(target, f)), reverse=True)
            if videos:
                main = os.path.splitext(videos[0])[0]
                for f in files:
                    stem, e = os.path.splitext(f)
                    if stem == main or (e.lower() in EXTRA and f.startswith(main)):
                        os.rename(os.path.join(target, f), os.path.join(target, new + f[len(main):]))
        else:
            os.makedirs(target)
            folder = os.path.dirname(full)
            stem = os.path.splitext(os.path.basename(full))[0]
            os.rename(full, os.path.join(target, new + ext))
            for f in os.listdir(folder):  # legendas soltas com o mesmo nome
                if f.startswith(stem) and os.path.splitext(f)[1].lower() in EXTRA:
                    os.rename(os.path.join(folder, f), os.path.join(target, new + f[len(stem):]))


def scan_jellyfin():
    try:
        key = re.search(r"SEERR_API_KEY=(\S+)", open("/etc/caddy/cusiflix.env").read()).group(1)
        req = urllib.request.Request("http://127.0.0.1:5055/api/v1/settings/jellyfin", headers={"X-Api-Key": key})
        jf = json.load(urllib.request.urlopen(req, timeout=10))
        url = f"http://127.0.0.1:{jf.get('port') or 8096}/Library/Refresh"
        req = urllib.request.Request(url, method="POST", headers={"Authorization": f'MediaBrowser Token="{jf["apiKey"]}"'})
        urllib.request.urlopen(req, timeout=10)
        return True
    except Exception:
        return False


def main():
    doit = "--aplicar" in sys.argv
    moves, untouched, skipped = plan()
    for full, target, is_dir, _, no_year in moves:
        warn = "   (sem ano: confira)" if no_year else ""
        print(f"{os.path.basename(full)}\n   -> {os.path.basename(target)}{warn}")
    for full, why in skipped:
        print(f"pulei {os.path.basename(full)}: {why}")
    print(f"\n{len(moves)} para arrumar, {untouched} já estavam certos ou são do Radarr.")
    if not moves:
        return
    if not doit:
        print("Nada foi alterado. Se os nomes novos estiverem bons:  sudo python3 renomear-filmes.py --aplicar")
        return
    apply(moves)
    print("Nomes arrumados.")
    if scan_jellyfin():
        print("Pedi ao Jellyfin para varrer a biblioteca: em alguns minutos os filmes aparecem com capa e país.")
    else:
        print("Agora no Jellyfin: Painel → Bibliotecas → Escanear todas as bibliotecas.")


if __name__ == "__main__":
    main()
