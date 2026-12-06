#!/usr/bin/env python3
"""
MusicBrainz vlna — featy (artist-credit) + producenti (relationships) pro top interprety.

Pro interprety s MBID stáhne releasy a u chybějících vytáhne:
- featy: recording.artist-credit (interpreti navíc oproti hlavnímu)
- producenti: recording.relationships (type=producer)

Dry-run (default) jen reportuje. --write generuje entity + hrany FEATURES/PRODUCED_BY.

Usage:
  python3 scripts/enrich-mb-credits.py --top N --artist <slug> [--write]
"""

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".content-cache"
ENTITIES_DIR = ROOT / "content" / "entities"

UA = {"User-Agent": "4rap.cz/1.0 (info@4rap.cz)"}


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
    p = ENTITIES_DIR / entity_id / "meta.json"
    if p.exists():
        try:
            return json.loads(p.read_text())
        except Exception:
            pass
    return {}


def norm(s):
    return "".join(c.lower() for c in s if c.isalnum())


def mb_get(url):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return json.loads(r.read())
    except Exception as e:
        return {"__err__": str(e)}


def resolve_artist_id(name, entities):
    target = norm(name)
    for e in entities.values():
        if e["type"] in ("artist", "collective") and norm(e["title"]) == target:
            return e["id"]
    return None


def resolve_producer_id(name, entities):
    target = norm(name)
    for e in entities.values():
        if e["type"] in ("producer", "artist") and norm(e["title"]) == target:
            return e["id"]
    return None


def extract_artists(artist_credit):
    """Jména interpretů z artist-credit (bez joinphrase)."""
    return [c["name"] for c in artist_credit if c.get("name") and c.get("name") != "Various Artists"]


def main():
    top_n = 100
    if "--top" in sys.argv:
        top_n = int(sys.argv[sys.argv.index("--top") + 1])
    only_slug = None
    if "--artist" in sys.argv:
        only_slug = sys.argv[sys.argv.index("--artist") + 1]
    write = "--write" in sys.argv

    entities = load_entities()
    artists = top_artists(top_n)

    existing_albums = set(norm(a["title"]) for a in entities.values() if a["type"] == "album")

    total_feats = 0
    total_producers = 0
    hits = 0

    for artist in artists:
        if only_slug and artist["slug"] != only_slug:
            continue
        meta = load_meta(artist["id"])
        mbid = meta.get("mbid")
        if not mbid:
            continue

        q = urllib.parse.urlencode({"artist": mbid, "type": "album", "fmt": "json", "limit": "100"})
        rel = mb_get(f"https://musicbrainz.org/ws/2/release?{q}")
        time.sleep(1.0)  # rate limit
        if "__err__" in rel:
            print(f"  ⚠️ {artist['title']}: {rel['__err__']}")
            continue

        for r in rel.get("releases", []):
            date = r.get("date", "")
            if not (date and date >= "2024"):
                continue
            if norm(r.get("title", "")) in existing_albums:
                continue

            rid = r.get("id")
            d = mb_get(
                f"https://musicbrainz.org/ws/2/release/{rid}?inc=recordings+artist-credits+artist-rels&fmt=json"
            )
            time.sleep(1.0)
            if "__err__" in d:
                continue

            feats = set()
            producers = set()
            for media in d.get("media", []):
                for track in media.get("tracks", []):
                    rec = track.get("recording") or {}
                    ac = rec.get("artist-credit") or []
                    names = extract_artists(ac)
                    for n in names:
                        if norm(n) != norm(artist["title"]):
                            feats.add(n)
                    for reln in rec.get("relationships", []):
                        if "producer" in (reln.get("type") or "").lower():
                            pname = (reln.get("artist") or {}).get("name")
                            if pname and norm(pname) != norm(artist["title"]):
                                producers.add(pname)

            feat_ids = [resolve_artist_id(n, entities) for n in feats]
            feat_ids = [f for f in feat_ids if f]
            prod_ids = [resolve_producer_id(n, entities) for n in producers]
            prod_ids = [p for p in prod_ids if p]

            if feat_ids or prod_ids:
                hits += 1
                total_feats += len(feat_ids)
                total_producers += len(prod_ids)
                print(f"  {artist['title']} — {r['title']} ({date})")
                if feats:
                    print(f"      featy: {', '.join(sorted(feats))}")
                if producers:
                    print(f"      producenti: {', '.join(sorted(producers))}")

    print(f"\nReleasy s kredity: {hits} | featů: {total_feats} | producentů: {total_producers}")


if __name__ == "__main__":
    main()
