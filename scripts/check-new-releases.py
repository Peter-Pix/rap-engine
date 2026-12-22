#!/usr/bin/env python3
"""
Detekce nových CZ/SK rap releasů (bez cache — čte content/entities přímo).

Pro interprety s Deezer ID / MBID stáhne seznam alb a porovná s vlastními
tituly daného interpreta. Vypíše chybějící releasy za posledních N dní.

Integrita:
- Tituly se porovnávají PER ARTIST — nové "Intro" jiného interpreta nemůže
  být potlačeno cizím "Intro".
- Výpadek zdroje je chyba (exit 2), ne "všechno máme zavedené".
- Výstup obsahuje externí ID a URL každého nálezu.

Usage:
  python3 scripts/check-new-releases.py [--days 45]
Exit codes:
  0 = kompletní sken, nic nechybí
  1 = chybí releasy (business nález)
  2 = výpadek zdroje / neúplný sken (operativa)
"""

import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTITIES_DIR = ROOT / "content" / "entities"

UA_DEEZER = {"User-Agent": "Mozilla/5.0"}
UA_MB = {"User-Agent": "4rap.cz/1.0 (info@4rap.cz)"}

MAX_PAGES = 5  # po 100 záznamech, abychom neviseli na obřím katalogu


def norm(s):
    return "".join(c.lower() for c in s if c.isalnum())


def artist_titles():
    """artist_id → normované tituly jeho alb a skladeb (z relations)."""
    titles: dict[str, set] = {}
    for pattern, key in (("album_*", "artists"), ("track_*", "primaryArtist"), ("track_*", "featuring")):
        for rel_path in ENTITIES_DIR.glob(f"{pattern}/relations.json"):
            try:
                rel = json.loads(rel_path.read_text())
            except Exception:
                continue
            for artist_id in rel.get(key) or []:
                if not isinstance(artist_id, str):
                    continue
                meta_path = rel_path.parent / "meta.json"
                try:
                    title = json.loads(meta_path.read_text()).get("title", "")
                except Exception:
                    continue
                titles.setdefault(artist_id, set()).add(norm(title))
    return titles


def deezer_get(url):
    req = urllib.request.Request(url, headers=UA_DEEZER)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read())
    except Exception as e:
        return {"__err__": str(e)}


def mb_get(url):
    req = urllib.request.Request(url, headers=UA_MB)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read())
    except Exception as e:
        return {"__err__": str(e)}


def main():
    raise SystemExit("Catalog freeze: job paused")
    days = 45
    if "--days" in sys.argv:
        days = int(sys.argv[sys.argv.index("--days") + 1])

    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")

    titles = artist_titles()
    artists = []
    for d in sorted(ENTITIES_DIR.glob("artist_*/meta.json")):
        try:
            m = json.loads(d.read_text())
        except Exception:
            continue
        if m.get("deezerId") or m.get("mbid"):
            artists.append((d.name, m.get("title", ""), m.get("deezerId"), m.get("mbid")))

    missing = []
    failures = []

    for artist_id, name, deezer_id, mbid in artists:
        releases = []  # (title, date, url)
        if deezer_id:
            for page in range(MAX_PAGES):
                url = f"https://api.deezer.com/artist/{deezer_id}/albums?limit=100&index={page * 100}"
                d = deezer_get(url)
                if "__err__" in d:
                    failures.append((name, artist_id, "deezer", d["__err__"]))
                    break
                data = d.get("data", [])
                for a in data:
                    releases.append((
                        a.get("title"),
                        a.get("release_date"),
                        a.get("link") or f"https://www.deezer.com/album/{a.get('id')}",
                    ))
                if len(data) < 100:
                    break
            else:
                failures.append((name, artist_id, "deezer", f"pagination cap {MAX_PAGES}00 reached"))
        elif mbid:
            q = urllib.parse.urlencode({"artist": mbid, "type": "album", "fmt": "json", "limit": "100"})
            d = mb_get(f"https://musicbrainz.org/ws/2/release?{q}")
            time.sleep(1.0)
            if "__err__" in d:
                failures.append((name, artist_id, "musicbrainz", d["__err__"]))
            else:
                for r in d.get("releases", []):
                    releases.append((
                        r.get("title"),
                        r.get("date"),
                        f"https://musicbrainz.org/release/{r.get('id')}",
                    ))

        own = titles.get(artist_id, set())
        for title, date, url in releases:
            if not title or not date:
                continue
            if date < cutoff:
                continue
            if norm(title) in own:
                continue
            missing.append((name, title, date, url))

    missing.sort(key=lambda x: x[2], reverse=True)

    print(f"## Chybějící releasy (posledních {days} dní)\n")
    if not missing:
        print("_Nic nového — všechny releasy za poslední měsíc máme zavedené._\n")
    else:
        print(f"Nalezeno **{len(missing)}** releasů, které nemáme v databázi:\n")
        for name, title, date, url in missing:
            print(f"- **{name}** — {title} ({date}) · [zdroj]({url})")
        print()

    if failures:
        print(f"## ⚠️ Výpadky zdrojů ({len(failures)})\n")
        for name, artist_id, provider, err in failures:
            print(f"- **{name}** ({provider}): `{err}`")
        print()

    # strojově čitelný souhrn pro GitHub Action
    print(f"<!-- MISSING_COUNT:{len(missing)} -->")
    print(f"<!-- SOURCE_FAILURES:{len(failures)} -->")

    if failures:
        return 2
    return 0 if not missing else 1


if __name__ == "__main__":
    sys.exit(main())
