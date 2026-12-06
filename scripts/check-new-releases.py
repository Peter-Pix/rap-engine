#!/usr/bin/env python3
"""
Detekce nových CZ/SK rap releasů (bez cache — čte content/entities přímo).

Pro interprety s Deezer ID / MBID stáhne seznam alb a porovná s existujícími
alby v content/entities. Vypíše chybějící releasy za posledních N dní (markdown).

Určeno pro GitHub Actions cron — spouští se bez npm/cache.

Usage:
  python3 scripts/check-new-releases.py [--days 45]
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


def norm(s):
    return "".join(c.lower() for c in s if c.isalnum())


def existing_titles():
    """Titles alb i tracků (singly ukládáme jako tracky)."""
    titles = set()
    for pat in ("album_*", "track_*"):
        for d in ENTITIES_DIR.glob(f"{pat}/meta.json"):
            try:
                titles.add(norm(json.loads(d.read_text()).get("title", "")))
            except Exception:
                pass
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
    days = 45
    if "--days" in sys.argv:
        days = int(sys.argv[sys.argv.index("--days") + 1])

    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")

    existing = existing_titles()
    artists = []
    for d in sorted(ENTITIES_DIR.glob("artist_*/meta.json")):
        try:
            m = json.loads(d.read_text())
        except Exception:
            continue
        if m.get("deezerId") or m.get("mbid"):
            artists.append((m.get("title", ""), m.get("deezerId"), m.get("mbid")))

    missing = []

    for name, deezer_id, mbid in artists:
        releases = []
        if deezer_id:
            d = deezer_get(f"https://api.deezer.com/artist/{deezer_id}/albums?limit=100")
            if "__err__" not in d:
                for a in d.get("data", []):
                    releases.append((a.get("title"), a.get("release_date")))
        elif mbid:
            q = urllib.parse.urlencode({"artist": mbid, "type": "album", "fmt": "json", "limit": "100"})
            d = mb_get(f"https://musicbrainz.org/ws/2/release?{q}")
            time.sleep(1.0)
            if "__err__" not in d:
                for r in d.get("releases", []):
                    releases.append((r.get("title"), r.get("date")))

        for title, date in releases:
            if not title or not date:
                continue
            if date < cutoff:
                continue
            if norm(title) in existing:
                continue
            missing.append((name, title, date))

    missing.sort(key=lambda x: x[2], reverse=True)

    print(f"## Chybějící releasy (posledních {days} dní)\n")
    if not missing:
        print("_Nic nového — všechny releasy za poslední měsíc máme zavedené._\n")
    else:
        print(f"Nalezeno **{len(missing)}** releasů, které nemáme v databázi:\n")
        for name, title, date in missing:
            print(f"- **{name}** — {title} ({date})")
        print()

    # strojově čitelný souhrn pro GitHub Action
    print(f"<!-- MISSING_COUNT:{len(missing)} -->")

    return 0 if not missing else 1


if __name__ == "__main__":
    sys.exit(main())
