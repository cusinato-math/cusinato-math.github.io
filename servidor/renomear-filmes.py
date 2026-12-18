#!/usr/bin/env python3
"""Arruma nomes de filmes copiados à mão para o formato que o Jellyfin reconhece: "Título (Ano)".

Exemplos:
  "Carlos Reichenbach - Alma Corsária (1993) [DVDRip]"  ->  "Alma Corsária (1993)"
  "(1987) - Anjos da Noite [DVDRip]"                    ->  "Anjos da Noite (1987)"
  "Ana Julia Travia - Outras (2017) [720p].mkv"         ->  pasta "Outras (2017)" com "Outras (2017).mkv"

Pastas com vários filmes dentro (ex.: "[Trilogia da Noite Paulistana]/(1986) - Cidade Oculta") viram uma pasta
por filme. Pastas sem nenhum vídeo (download que falhou) ficam como estão.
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
YEAR_PAREN = re.compile(r"\((19\d\d|20\d\d)\)")
YEAR_BARE = re.compile(r"\b(19\d\d|20\d\d)\b")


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
    # O ano entre parênteses vale mais que um número solto ("Babilônia 2000 (2001)" é de 2001).
    pattern = YEAR_PAREN if any(YEAR_PAREN.search(p) for p in parts) else YEAR_BARE
    for i, part in enumerate(parts):
        m = pattern.search(part)
        if not m:
            continue
        year = m.group(1)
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
            title = clean(YEAR_PAREN.sub(" ", YEAR_BARE.sub(" ", title)))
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


def videos_in(folder):
    return [f for f in os.listdir(folder) if os.path.splitext(f)[1].lower() in VIDEO and os.path.isfile(os.path.join(folder, f))]


def new_name(base, fallback=None):
    title, year = proper_name(base)
    if not year and fallback:
        year = proper_name(fallback)[1]
    return (f"{title} ({year})" if year else title), year is None, title


def plan():
    """Lista de (origem, destino, é pasta?, extensão, sem ano?) e as pastas que podem ficar vazias."""
    managed = radarr_folders()
    moves, untouched, skipped, parents = [], 0, [], []
    taken = set()

    def add(src, root, name, is_dir, ext, no_year):
        target = os.path.join(root, name)
        if os.path.realpath(target) == os.path.realpath(src):
            return False
        if os.path.exists(target) or target in taken:
            skipped.append((src, f"já existe {name}"))
            return False
        taken.add(target)
        moves.append((src, target, is_dir, ext, no_year))
        return True

    for root in ROOTS:
        if not os.path.isdir(root):
            continue
        for entry in sorted(os.listdir(root)):
            full = os.path.join(root, entry)
            if os.path.realpath(full) in managed:
                untouched += 1
                continue
            if os.path.isfile(full):
                base, ext = os.path.splitext(entry)
                if ext.lower() not in VIDEO:
                    continue
                name, no_year, title = new_name(base)
                if not title:
                    skipped.append((full, "não entendi o nome"))
                elif not add(full, root, name, False, ext, no_year):
                    untouched += 1
                continue
            if not os.path.isdir(full):
                continue
            if any(f.endswith(".gdown.part") for _, _, fs in os.walk(full) for f in fs):
                skipped.append((full, "ainda baixando"))
                continue
            if videos_in(full):
                name, no_year, title = new_name(entry)
                if not title:
                    skipped.append((full, "não entendi o nome"))
                elif not add(full, root, name, True, "", no_year):
                    untouched += 1
                continue
            # Sem vídeo direto: pasta com vários filmes, ou um filme numa subpasta.
            subs = [os.path.join(full, d) for d in sorted(os.listdir(full))
                    if os.path.isdir(os.path.join(full, d)) and videos_in(os.path.join(full, d))]
            if not subs:
                continue  # nenhum vídeo (download que falhou): fica como está
            moved = 0
            for sub in subs:
                name, no_year, title = new_name(os.path.basename(sub), fallback=entry)
                if title and add(sub, root, name, True, "", no_year):
                    moved += 1
            if moved:
                parents.append(full)
    return moves, untouched, skipped, parents


def apply(moves, parents):
    for full, target, is_dir, ext, _ in moves:
        new = os.path.basename(target)
        if is_dir:
            os.rename(full, target)
            videos = sorted(videos_in(target), key=lambda f: os.path.getsize(os.path.join(target, f)), reverse=True)
            if videos:
                main = os.path.splitext(videos[0])[0]
                for f in os.listdir(target):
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
    for folder in parents:  # pasta de coleção que ficou vazia
        try:
            os.rmdir(folder)
        except OSError:
            pass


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
    moves, untouched, skipped, parents = plan()
    for full, target, is_dir, _, no_year in moves:
        warn = "   (sem ano: confira)" if no_year else ""
        shown = os.path.relpath(full, os.path.dirname(target))
        print(f"{shown}\n   -> {os.path.basename(target)}{warn}")
    for full, why in skipped:
        print(f"pulei {os.path.basename(full)}: {why}")
    print(f"\n{len(moves)} para arrumar, {untouched} já estavam certos ou são do Radarr.")
    if not moves:
        return
    if not doit:
        print("Nada foi alterado. Se os nomes novos estiverem bons:  sudo python3 renomear-filmes.py --aplicar")
        return
    apply(moves, parents)
    print("Nomes arrumados.")
    if scan_jellyfin():
        print("Pedi ao Jellyfin para varrer a biblioteca: em alguns minutos os filmes aparecem com capa e país.")
    else:
        print("Agora no Jellyfin: Painel → Bibliotecas → Escanear todas as bibliotecas.")


if __name__ == "__main__":
    main()
