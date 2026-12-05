#!/usr/bin/env python3
"""
Fetch + porovnání diskografie top interpretů (Deezer + MusicBrainz).

Pro každého interpreta z top N (podle vazeb) stáhne seznam alb z autoritativního
zdroje (Deezer ID → Deezer API, MBID → MusicBrainz) a porovná s DB — co chybí.
Vypíše report chybějících releasů (dry-run; NIC nezapisuje).

Usage:
  python3 scripts/enrich-top-artists.py [--top N] [--limit-requests M]
"""

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".content-cache"

UA = {"User-Agent": "rap-knowledge-graph/1.0 (contact: 4rap.cz)"}


def load_entities():
    return json.loads((CACHE / "entities.json").read_text())


def load_graph():
    return json.loads((CACHE / "graph.json").read_text())


def top_artists(n=100):
    entities = load_entities()
    graph = load_graph()
    deg = {}
    for e in graph:
        deg[e["from"]] = deg.get(e["from"], 0) + 1
        deg[e["to"]] = deg.get(e["to"], 0) + 1
    return sorted(
        (e for e in entities.values() if e["type"] == "artist"),
        key=lambda a: -(deg.get(a["id"], 0)),
    )[:n]


def load_meta(entity_id):
    p = ROOT / "content" / "entities" / entity_id / "meta.json"
    if p.exists():
        try:
            return json.loads(p.read_text())
        except Exception:
            pass
    return {}


def deezer_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read())
    except Exception as e:
        return {"__err__": str(e)}


def mb_get(url):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read())
    except Exception as e:
        return {"__err__": str(e)}


def deezer_albums(deezer_id):
    d = deezer_get(f"https://api.deezer.com/artist/{deezer_id}/albums?limit=100")
    if "__err__" in d:
        return [], d["__err__"]
    out = []
    for a in d.get("data", []):
        out.append({
            "title": a.get("title"),
            "date": a.get("release_date"),
            "id": a.get("id"),
            "tracks": (a.get("nb_tracks") or 0),
        })
    return out, None


def mb_releases(mbid):
    q = urllib.parse.urlencode({"artist": mbid, "type": "album", "fmt": "json", "limit": "100"})
    d = mb_get(f"https://musicbrainz.org/ws/2/release?{q}")
    if "__err__" in d:
        return [], d["__err__"]
    out = []
    for r in d.get("releases", []):
        date = r.get("date", "")
        out.append({
            "title": r.get("title"),
            "date": date,
            "id": r.get("id"),
            "tracks": (r.get("track-count") or 0),
        })
    return out, None


def norm(s):
    return "".join(c.lower() for c in s if c.isalnum())


def existing_album_titles(entities, artist_id, graph):
    albums = set()
    for e in graph:
        if e.get("from") == artist_id and e.get("relation") == "HAS_ALBUM":
            ent = entities.get(e.get("to"))
            if ent:
                albums.add(norm(ent["title"]))
    return albums


def main():
    top_n = 100
    if "--top" in sys.argv:
        top_n = int(sys.argv[sys.argv.index("--top") + 1])

    entities = load_entities()
    graph = load_graph()
    artists = top_artists(top_n)

    print(f"Top {len(artists)} interpretů — fetch diskografie (dry-run)\n")

    total_missing = 0
    for a in artists:
        meta = load_meta(a["id"])
        deezer_id = meta.get("deezerId")
        mbid = meta.get("mbid")

        releases, err = [], None
        src = None
        if deezer_id:
            releases, err = deezer_albums(deezer_id)
            src = "deezer"
        elif mbid:
            releases, err = mb_releases(mbid)
            src = "musicbrainz"
            time.sleep(1.0)  # MB rate limit

        if err:
            print(f"  ⚠️ {a['title']}: {err}")
            continue
        if not releases:
            continue

        existing = existing_album_titles(entities, a["id"], graph)
        # missing = releasy s datem ≥ 2024, které nejsou v DB
        missing = [
            r for r in releases
            if r["title"] and norm(r["title"]) not in existing
            and r["date"] and r["date"] >= "2024"
        ]
        if missing:
            total_missing += len(missing)
            print(f"  🔴 {a['title']} ({src}): chybí {len(missing)} releasů")
            for r in sorted(missing, key=lambda x: x["date"], reverse=True)[:6]:
                print(f"       - {r['title']} ({r['date']}, {r['tracks']} skladeb)")

    print(f"\nCelkem chybějících releasů (od 2024): {total_missing}")


if __name__ == "__main__":
    main()
