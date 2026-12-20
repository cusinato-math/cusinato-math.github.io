#!/usr/bin/env python3
"""Confere se o Jellyfin reconheceu cada filme certo e propõe a troca quando não.

Para cada filme, compara o nome da pasta ("Título (Ano)") e a duração do arquivo com o que o Jellyfin
achou. Pega casos como o filme ter virado um making-of ou documentário sobre ele (duração e ano não
batem) ou um filme de nome parecido (Amélia x Amélie). Procura o certo no TMDB pelo Seerr.

  sudo python3 rever-filmes.py                 só mostra a lista numerada (não muda nada)
  sudo python3 rever-filmes.py --aplicar       troca os marcados como "certeza"
  sudo python3 rever-filmes.py --aplicar 3 7   troca também os números 3 e 7 da lista
  sudo python3 rever-filmes.py --aplicar 5=25237   põe no número 5 o filme do TMDB 25237
"""
import concurrent.futures
import difflib
import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ENV = os.environ.get("REVER_ENV", "/etc/caddy/cusiflix.env")
SEERR = os.environ.get("REVER_SEERR", "http://127.0.0.1:5055")
JF_HOST = os.environ.get("REVER_JF_HOST", "127.0.0.1")
FOLDER = re.compile(r"^(.*?)\s*\((\d{4})\)")
TMDB_TAG = re.compile(r"[\[{]tmdb(?:id)?[-=](\d+)[\]}]", re.I)
ARTICLE = re.compile(r"^(the|a|an|o|os|as|le|la|les|el|los|las|il|lo|gli|i|der|die|das)\s+")


def call(url, headers=None, body=None, tries=3):
    for attempt in range(tries):
        req = urllib.request.Request(url, headers=headers or {}, data=body, method="POST" if body is not None else "GET")
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            return json.loads(data) if data else None
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if attempt == tries - 1 or e.code < 500 and e.code != 429:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == tries - 1:
                raise


def norm(text):
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    text = re.sub(r"&", " e ", text)
    text = re.sub(r"[^a-z0-9]+", " ", text).strip()
    return ARTICLE.sub("", text)


def title_score(want, names):
    w = norm(want)
    best = 0.0
    for name in names:
        n = norm(name)
        if not w or not n:
            continue
        r = 1.0 if w == n else difflib.SequenceMatcher(None, w, n).ratio()
        best = max(best, r)
    return best


def year_of(date):
    m = re.match(r"(\d{4})", str(date or ""))
    return int(m.group(1)) if m else None


def fit(film, names, year, runtime):
    """Nota de 0 a 1 de quanto um filme do TMDB combina com a pasta e o arquivo."""
    ts = title_score(film["title"], names)
    if film["year"] is None or year is None:
        ys = 0.7
    else:
        d = abs(film["year"] - year)
        ys = 1.0 if d <= 1 else 0.4 if d == 2 else 0.0
    if not runtime or not film["minutes"]:
        rs = 1.0
    else:
        q = film["minutes"] / runtime
        rs = 1.0 if 0.75 <= q <= 1.33 else 0.5 if 0.6 <= q <= 1.6 else 0.0
    return round(0.55 * ts + 0.25 * ys + 0.20 * rs, 3), ts, ys, rs


class Tmdb:
    """O TMDB através do Seerr (usa a chave que o cusiflix já usa)."""

    def __init__(self, key):
        self.h = {"X-Api-Key": key}
        self.cache = {}

    def movie(self, tmdb):
        if tmdb not in self.cache:
            self.cache[tmdb] = call(f"{SEERR}/api/v1/movie/{tmdb}?language=en", self.h)
        return self.cache[tmdb]

    def search(self, query, lang):
        q = urllib.parse.quote(query, safe="")
        res = call(f"{SEERR}/api/v1/search?query={q}&page=1&language={lang}", self.h) or {}
        return [r for r in res.get("results", []) if r.get("mediaType") == "movie"]


def describe(film):
    return f"{film['title']} ({film['year'] or '?'})" + (f", {film['runtime']} min" if film.get("runtime") else "")


def check(item, tmdb):
    path = item.get("Path") or ""
    parts = path.replace("\\", "/").split("/")
    folder = parts[-2] if len(parts) >= 2 else parts[-1]
    m = FOLDER.match(folder) or FOLDER.match(os.path.splitext(parts[-1])[0])
    if m:
        want, year = m.group(1).strip(), int(m.group(2))
    else:
        want, year = os.path.splitext(parts[-1])[0], None
    tag = TMDB_TAG.search(path)
    ticks = ((item.get("MediaSources") or [{}])[0].get("RunTimeTicks")) or item.get("RunTimeTicks")
    minutes = round(ticks / 600_000_000) if ticks else None
    film = {"title": want, "year": year, "minutes": minutes}
    ids = item.get("ProviderIds") or {}
    cur_id = ids.get("Tmdb") or ids.get("tmdb")
    current = None
    if cur_id:
        d = tmdb.movie(cur_id)
        if d:
            names = [item.get("Name"), item.get("OriginalTitle"), d.get("title"), d.get("originalTitle")]
            current = {"id": str(cur_id), "title": item.get("Name") or d.get("title"), "year": year_of(d.get("releaseDate")),
                       "runtime": d.get("runtime")}
            current["score"] = fit(film, names, current["year"], d.get("runtime"))[0]
    result = {"item": item, "folder": folder, "film": film, "current": current, "proposal": None, "sure": False}
    if tag and (not current or current["id"] != tag.group(1)):
        d = tmdb.movie(tag.group(1))
        if d:
            result["proposal"] = {"id": tag.group(1), "title": d.get("title"), "year": year_of(d.get("releaseDate")),
                                  "runtime": d.get("runtime"), "imdb": (d.get("externalIds") or {}).get("imdbId")}
            result["sure"] = True
            result["why"] = "a pasta diz outro filme do TMDB"
        return result
    if current and current["score"] >= 0.95:
        return None

    # Procura candidatos em português e em inglês e junta os nomes de cada um.
    found = {}
    for lang in ("pt-BR", "en"):
        for r in tmdb.search(want, lang)[:8]:
            c = found.setdefault(str(r["id"]), {"id": str(r["id"]), "names": set(), "year": year_of(r.get("releaseDate")),
                                                "title_pt": None})
            c["names"].update(n for n in (r.get("title"), r.get("originalTitle")) if n)
            if lang == "pt-BR":
                c["title_pt"] = r.get("title")
    pre = sorted(found.values(), key=lambda c: -fit(film, c["names"], c["year"], None)[0])[:4]
    scored = []
    for c in pre:
        d = tmdb.movie(c["id"]) or {}
        c["names"].update(n for n in (d.get("title"), d.get("originalTitle")) if n)
        c["runtime"] = d.get("runtime")
        c["imdb"] = (d.get("externalIds") or {}).get("imdbId")
        c["year"] = year_of(d.get("releaseDate")) or c["year"]
        c["title"] = c["title_pt"] or d.get("title") or next(iter(c["names"]), "?")
        c["score"], c["ts"], c["ys"], c["rs"] = fit(film, c["names"], c["year"], c["runtime"])
        scored.append(c)
    scored.sort(key=lambda c: -c["score"])
    best = scored[0] if scored else None
    reasons = []
    if not current:
        reasons.append("sem identificação")
    else:
        if current["year"] and year and abs(current["year"] - year) > 1:
            reasons.append(f"ano {current['year']} ≠ {year}")
        if current["runtime"] and minutes and not 0.6 <= minutes / current["runtime"] <= 1.6:
            reasons.append(f"duração {current['runtime']} min ≠ arquivo {minutes} min")
    if best and (not current or best["id"] != current["id"]) and best["score"] > (current["score"] if current else 0) + 0.05:
        second = scored[1]["score"] if len(scored) > 1 else 0
        if current and current["id"] != best["id"]:
            second = max(second, current["score"])
        result["proposal"] = best
        result["sure"] = best["score"] >= 0.9 and best["ts"] >= 0.85 and best["ys"] == 1.0 and best["score"] - second >= 0.05
    elif current and current["score"] >= 0.75 and not reasons:
        return None  # nada melhor à vista e nada gritante: deixa como está
    if not result["proposal"]:
        reasons.append("não achei um candidato melhor")
    result["why"] = "; ".join(reasons) or "o nome da pasta combina mais com outro filme"
    return result


def apply(base, auth, item, film):
    body = {"Name": film["title"], "ProductionYear": film["year"],
            "ProviderIds": {"Tmdb": str(film["id"])} | ({"Imdb": film["imdb"]} if film.get("imdb") else {})}
    call(f"{base}/Items/RemoteSearch/Apply/{item['Id']}?replaceAllImages=true", auth, json.dumps(body).encode())


def main():
    args = sys.argv[1:]
    doing = "--aplicar" in args
    picks, manual = set(), {}
    for a in args:
        if a == "--aplicar":
            continue
        m = re.fullmatch(r"(\d+)(?:=(\d+))?", a)
        if not m:
            raise SystemExit(__doc__)
        if m.group(2):
            manual[int(m.group(1))] = m.group(2)
        else:
            picks.add(int(m.group(1)))
    try:
        key = re.search(r"SEERR_API_KEY=(\S+)", open(ENV).read()).group(1)
    except PermissionError:
        raise SystemExit("Rode com sudo:  sudo python3 rever-filmes.py")
    tmdb = Tmdb(key)
    jf = call(f"{SEERR}/api/v1/settings/jellyfin", tmdb.h)
    base = f"http://{JF_HOST}:{jf.get('port') or 8096}"
    auth = {"Authorization": f'MediaBrowser Token="{jf["apiKey"]}"', "Content-Type": "application/json"}
    q = urllib.parse.urlencode({"IncludeItemTypes": "Movie", "Recursive": "true",
                                "Fields": "Path,ProviderIds,OriginalTitle,MediaSources,ProductionYear"})
    items = sorted(call(f"{base}/Items?{q}", auth)["Items"], key=lambda i: (i.get("Path") or "").lower())

    results, done = [], 0
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        for r in pool.map(lambda i: check(i, tmdb), items):
            done += 1
            print(f"\rconferindo {done}/{len(items)}", end="", flush=True)
            if r:
                results.append(r)
    print("\r" + " " * 30 + "\r", end="")

    by_id = {}
    for i in items:
        t = (i.get("ProviderIds") or {}).get("Tmdb")
        if t:
            by_id.setdefault(t, []).append(i)

    if not results:
        print(f"Todos os {len(items)} filmes parecem reconhecidos certo.")
    for n, r in enumerate(results, 1):
        cur, prop = r["current"], r["proposal"]
        print(f"{n:>2}. Pasta: {r['folder']}" + (f"  ·  arquivo {r['film']['minutes']} min" if r["film"]["minutes"] else ""))
        print(f"    agora:  {describe(cur) if cur else 'não reconhecido'}")
        print(f"    motivo: {r['why']}")
        if prop:
            print(f"    trocar: {describe(prop)}  ·  tmdb {prop['id']}  [{'certeza' if r['sure'] else 'conferir'}]")
        print()

    dups = {t: v for t, v in by_id.items() if len(v) > 1}
    if dups:
        print("Mesmo filme em mais de uma pasta (pode ser cópia repetida):")
        for v in dups.values():
            print("  - " + " | ".join(os.path.basename(os.path.dirname(i.get("Path") or "")) for i in v))
        print()

    if not doing:
        sure = sum(1 for r in results if r["sure"])
        print(f"{len(results)} para conferir, {sure} com certeza. Nada foi mudado.")
        print("Para trocar os de certeza:  sudo python3 rever-filmes.py --aplicar")
        print("Para trocar outros números junto:  sudo python3 rever-filmes.py --aplicar 3 7")
        print("Para pôr um filme específico do TMDB no número 5:  sudo python3 rever-filmes.py --aplicar 5=25237")
        return

    changed = 0
    for n, r in enumerate(results, 1):
        film = None
        if n in manual:
            d = tmdb.movie(manual[n])
            if not d:
                print(f"{n:>2}. TMDB {manual[n]} não existe, pulei")
                continue
            film = {"id": manual[n], "title": d.get("title"), "year": year_of(d.get("releaseDate")),
                    "imdb": (d.get("externalIds") or {}).get("imdbId")}
        elif r["proposal"] and (r["sure"] or n in picks):
            film = r["proposal"]
        if not film:
            continue
        apply(base, auth, r["item"], film)
        changed += 1
        print(f"{n:>2}. {r['folder']}  ->  {film['title']} ({film['year']})")
    print(f"{changed} filme(s) trocado(s). O Jellyfin busca capa e sinopse novas em alguns minutos.")


if __name__ == "__main__":
    main()
