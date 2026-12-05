#!/usr/bin/env python3
"""
Generování entit z chybějících releasů (Deezer + MusicBrainz).

Navazuje na enrich-top-artists.py (fetch + porovnání). Tenhle skript pro
chybějící releasy stáhne tracklist + kredity a vygeneruje entity soubory:
- album: meta.json + entity.mdx + relations.json
- track: meta.json + entity.mdx + relations.json (feat/interpret z názvu + contributorů)

Dry-run (default): jen vypíše, co by vytvořil. --write: zapíše do content/entities/.

Usage:
  python3 scripts/enrich-top-artists-generate.py --top N --artist <slug> [--write]
"""

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".content-cache"
ENTITIES_DIR = ROOT / "content" / "entities"

UA = {"User-Agent": "Mozilla/5.0"}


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


def slugify(s):
    """CZK-friendly slug z názvu."""
    mapping = {
        "á": "a", "ä": "a", "č": "c", "ď": "d", "é": "e", "ě": "e",
        "í": "i", "ľ": "l", "ĺ": "l", "ň": "n", "ó": "o", "ö": "o",
        "ô": "o", "ř": "r", "š": "s", "ť": "t", "ú": "u", "ů": "u",
        "ü": "u", "ý": "y", "ž": "z",
    }
    s = s.lower()
    s = "".join(mapping.get(c, c) for c in s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def deezer_get(url):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read())
    except Exception as e:
        return {"__err__": str(e)}


def deezer_album_tracks(album_id):
    d = deezer_get(f"https://api.deezer.com/album/{album_id}/tracks?limit=100")
    if "__err__" in d:
        return [], d["__err__"]
    out = []
    for t in d.get("data", []):
        contribs = t.get("contributors") or []
        out.append({
            "title": t.get("title"),
            "duration": t.get("duration"),
            "artist": (t.get("artist") or {}).get("name"),
            "contributors": [c.get("name") for c in contribs if c.get("name")],
        })
    return out, None


def deezer_album(album_id):
    d = deezer_get(f"https://api.deezer.com/album/{album_id}")
    return d


def parse_feat(title):
    """Vytáhni feat jména z názvu tracku ('X feat. A & B' → [A, B])."""
    m = re.search(r"\(?\s*feat\.?\s+(.+?)\)?$", title, re.I)
    if not m:
        return []
    names = re.split(r"[,&]| a | and ", m.group(1))
    return [n.strip(" .()[]") for n in names if n.strip(" .()[]")]


def resolve_artist_id(name, entities):
    """Najdi existující artist entitu podle názvu (přesná shoda)."""
    target = norm(name)
    for e in entities.values():
        if e["type"] == "artist" and norm(e["title"]) == target:
            return e["id"]
    return None


def main():
    top_n = 100
    if "--top" in sys.argv:
        top_n = int(sys.argv[sys.argv.index("--top") + 1])
    only_slug = None
    if "--artist" in sys.argv:
        only_slug = sys.argv[sys.argv.index("--artist") + 1]
    write = "--write" in sys.argv

    entities = load_entities()
    graph = load_graph()
    artists = top_artists(top_n)

    # existující album title (per artist) — pro porovnání
    existing = set(norm(a["title"]) for a in entities.values() if a["type"] == "album")

    created = []

    for artist in artists:
        if only_slug and artist["slug"] != only_slug:
            continue
        meta = load_meta(artist["id"])
        deezer_id = meta.get("deezerId")
        if not deezer_id:
            continue

        albums = deezer_get(f"https://api.deezer.com/artist/{deezer_id}/albums?limit=100")
        if "__err__" in albums:
            continue

        missing = []
        for a in albums.get("data", []):
            if a.get("release_date") and a["release_date"] >= "2024" and a.get("title"):
                if norm(a["title"]) not in existing:
                    missing.append(a)

        for alb in missing:
            slug = slugify(alb["title"])
            if not slug:
                continue

            tracks, err = deezer_album_tracks(alb["id"])
            if err:
                print(f"  ⚠️ {artist['title']} — {alb['title']}: {err}")
                continue
            if not tracks:
                continue

            # SINGLE (1 track) → track entita, ne album
            if len(tracks) == 1:
                t = tracks[0]
                tslug = f"{slug}-{slugify(t['title'])}" or slug
                tid = f"track_{tslug}"
                if tid in entities:
                    continue
                feats = [resolve_artist_id(n, entities) for n in parse_feat(t["title"])]
                feats = [f for f in feats if f and f != artist["id"]]
                track_meta = {
                    "id": tid, "type": "track", "slug": tslug, "title": t["title"],
                    "description": f"Skladba od {artist['title']} z {alb['release_date'][:4]}.",
                    "publishedAt": alb["release_date"],
                    "extraMeta": {"duration": t["duration"]},
                    "verification": "verified",
                }
                track_rel = {
                    "primaryArtist": [artist["id"]], "belongsToAlbum": [],
                    "producers": [], "featuring": feats,
                    "labels": [], "genres": [], "styles": [], "themes": [],
                    "moods": [], "related": [],
                }
                created.append((artist["title"], tid, track_meta, track_rel, True))
                print(f"  {'✍️' if write else '👀'} {artist['title']} — {t['title']} (singl, {len(feats)} featů)")
                if write:
                    td = ENTITIES_DIR / tid
                    td.mkdir(parents=True, exist_ok=True)
                    (td / "meta.json").write_text(json.dumps(track_meta, ensure_ascii=False, indent=2) + "\n")
                    (td / "relations.json").write_text(json.dumps(track_rel, ensure_ascii=False, indent=2) + "\n")
                    (td / "entity.mdx").write_text(
                        f"## O skladbě\n\n„{t['title']}\" je singl od [{artist['title']}](/raperi/{artist['slug']}) z {alb['release_date'][:4]}.\n"
                    )
                continue

            # ALBUM (2+ tracků) → album + tracky
            album_id = f"album_{slug}"
            if album_id in entities:
                continue

            album_meta = {
                "id": album_id, "type": "album", "slug": slug,
                "title": alb["title"],
                "description": f"Album od {artist['title']} z {alb['release_date'][:4]}.",
                "publishedAt": alb["release_date"],
                "year": int(alb["release_date"][:4]),
                "trackCount": len(tracks),
                "sourceUrls": {"deezer": f"https://www.deezer.com/album/{alb['id']}"},
                "verification": "verified",
            }

            # feats z názvů tracků
            feat_ids = []
            for t in tracks:
                for name in parse_feat(t["title"]):
                    aid = resolve_artist_id(name, entities)
                    if aid and aid not in feat_ids and aid != artist["id"]:
                        feat_ids.append(aid)

            album_rel = {
                "albums": [], "artists": [artist["id"]], "genres": [],
                "influencedBy": [], "labels": [], "locations": [],
                "moods": [], "partOf": [], "related": [], "scenes": [],
                "styles": [], "themes": [], "tracks": [],
            }

            track_entities = []
            for t in tracks:
                tpart = slugify(t["title"])
                if not tpart or not t["title"]:
                    continue
                tslug = f"{slug}-{tpart}"
                if not tslug:
                    continue
                tid = f"track_{tslug}"
                if tid in entities:
                    continue
                feats = [n for n in parse_feat(t["title"])]
                feat_ids_track = [resolve_artist_id(n, entities) for n in feats]
                feat_ids_track = [f for f in feat_ids_track if f and f != artist["id"]]

                track_meta = {
                    "id": tid, "type": "track", "slug": tslug, "title": t["title"],
                    "description": f"Skladba od {artist['title']} z {alb['release_date'][:4]}.",
                    "publishedAt": alb["release_date"],
                    "extraMeta": {"duration": t["duration"]},
                    "verification": "verified",
                }
                track_rel = {
                    "primaryArtist": [artist["id"]], "belongsToAlbum": [album_id],
                    "producers": [], "featuring": feat_ids_track,
                    "labels": [], "genres": [], "styles": [], "themes": [],
                    "moods": [], "related": [],
                }
                track_entities.append((tid, track_meta, track_rel))
                album_rel["tracks"].append(tid)

            created.append((artist["title"], album_id, album_meta, album_rel, track_entities))
            print(f"  {'✍️' if write else '👀'} {artist['title']} — {alb['title']} ({len(track_entities)} tracků, {len(feat_ids)} featů)")

            if write:
                d = ENTITIES_DIR / album_id
                d.mkdir(parents=True, exist_ok=True)
                (d / "meta.json").write_text(json.dumps(album_meta, ensure_ascii=False, indent=2) + "\n")
                (d / "relations.json").write_text(json.dumps(album_rel, ensure_ascii=False, indent=2) + "\n")
                (d / "entity.mdx").write_text(
                    f"---\nid: {album_id}\ntype: album\ntitle: \"{album_meta['title']}\"\n---\n# {album_meta['title']}\n\n## Kontext\n\n{album_meta['title']} je album od [{artist['title']}](/raperi/{artist['slug']}) z {album_meta['year']}. Obsahuje {len(track_entities)} skladeb.\n"
                )
                for tid, tm, tr in track_entities:
                    td = ENTITIES_DIR / tid
                    td.mkdir(parents=True, exist_ok=True)
                    (td / "meta.json").write_text(json.dumps(tm, ensure_ascii=False, indent=2) + "\n")
                    (td / "relations.json").write_text(json.dumps(tr, ensure_ascii=False, indent=2) + "\n")
                    (td / "entity.mdx").write_text(
                        f"## O skladbě\n\n„{tm['title']}\" je skladba od [{artist['title']}](/raperi/{artist['slug']}) z alba [{album_meta['title']}](/alba/{slug}).\n"
                    )
                # artist relations: přidej album
                arp = ENTITIES_DIR / artist["id"] / "relations.json"
                if arp.exists():
                    ar = json.loads(arp.read_text())
                    ar.setdefault("albums", [])
                    if album_id not in ar["albums"]:
                        ar["albums"].append(album_id)
                        arp.write_text(json.dumps(ar, ensure_ascii=False, indent=2) + "\n")

    print(f"\n{'Zapsáno' if write else 'Dry-run'} {len(created)} alb (s tracklisty). Pro zápis: --write")


if __name__ == "__main__":
    main()
