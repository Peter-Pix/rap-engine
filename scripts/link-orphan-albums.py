#!/usr/bin/env python3
"""Dolinkování alb, která mají tracks.json, ale žádné track entity.

Cíl: 18 legacy alb + Krtek Forever (Yzomandias & Nik Tendo).
"""
from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
OUT = ROOT / "reports" / "link-orphan-albums.json"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:60]


def meta(eid: str) -> dict:
    p = ENT / eid / "meta.json"
    return json.loads(p.read_text()) if p.exists() else {}


def rel(eid: str) -> dict:
    p = ENT / eid / "relations.json"
    return json.loads(p.read_text()) if p.exists() else {}


def save_meta(eid: str, m: dict) -> None:
    (ENT / eid / "meta.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")


def save_rel(eid: str, r: dict) -> None:
    (ENT / eid / "relations.json").write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")


def default_rel() -> dict:
    return {"albums": [], "artists": [], "genres": [], "influencedBy": [], "labels": [], "locations": [], "moods": [], "partOf": [], "related": [], "scenes": [], "styles": [], "themes": [], "tracks": []}


def main() -> int:
    cache = json.loads(CACHE.read_text())
    no_tracks = [eid for eid, e in cache.items() if e.get("type") == "album" and not ((e.get("outbound") or {}).get("HAS_TRACK"))]
    with_tracks = [x for x in no_tracks if (ENT / x / "tracks.json").exists()]
    planned = set()
    created = []
    linked = []
    skipped = []

    for aid in with_tracks:
        am = meta(aid)
        ar = rel(aid)
        artists = list(ar.get("artists") or [])
        if aid == "album_krtek-forever":
            artists = ["artist_yzomandias", "artist_nik-tendo"]
            ar["artists"] = artists
            for art in artists:
                ap = ENT / art / "relations.json"
                if ap.exists():
                    r = json.loads(ap.read_text())
                    arr = r.setdefault("albums", [])
                    if aid not in arr:
                        arr.append(aid)
                        ap.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")
        if not artists:
            skipped.append({"album": aid, "reason": "bez interpreta"})
            continue
        data = json.loads((ENT / aid / "tracks.json").read_text())
        rows = data.get("tracks") or []
        seen = set()
        track_ids = []
        for i, row in enumerate(rows, 1):
            title = str(row.get("title") or "").strip()
            if not title:
                continue
            sig = norm(title)
            if sig in seen:
                continue
            seen.add(sig)
            artist = artists[0]
            artist_title = (cache.get(artist) or {}).get("title") or artist.replace("artist_", "")
            base = f"track_{slugify(artist_title)}-{slugify(title)}"
            if base.endswith("-"):
                base = f"track_{slugify(artist_title)}-track-{i}"
            tid, n = base, 2
            while tid in planned or (ENT / tid).exists():
                tid = f"{base}-{n}"
                n += 1
            planned.add(tid)
            dur = row.get("duration") or ""
            if not dur and row.get("duration_sec"):
                sec = int(row["duration_sec"])
                dur = f"{sec // 60}:{sec % 60:02d}"
            source = f"https://musicbrainz.org/release/{data['musicbrainz_id']}" if data.get("musicbrainz_id") else (am.get("sourceUrls") or [""])[0]
            m = {
                "id": tid,
                "type": "track",
                "title": title,
                "slug": tid.replace("track_", ""),
                "description": f"„{title}“ je skladba z alba {am.get('title')} ({am.get('year')}).",
                "publishedAt": f"{am.get('year')}-01-01",
                "sourceFormat": "graph-folder",
                "verification": "partial",
                "extraMeta": {"duration": dur, "sources": [source] if source else [], "isStub": True, "noindex": True},
            }
            r = {
                "primaryArtist": artists,
                "belongsToAlbum": [aid],
                "labels": ar.get("labels") or [],
                "genres": ar.get("genres") or [],
            }
            d = ENT / tid
            d.mkdir(parents=True, exist_ok=True)
            save_meta(tid, m)
            save_rel(tid, r)
            (d / "entity.mdx").write_text(
                f"## O skladbě\n\n„{title}“ je skladba z alba {am.get('title')} ({am.get('year')}).\n\n## Zdroje\n\n- [{source}]({source})\n"
            )
            track_ids.append(tid)
            created.append({"album": aid, "track": tid, "title": title})
        if track_ids:
            ar["tracks"] = track_ids
            save_rel(aid, ar)
            if (am.get("verification") == "unverified"):
                am["verification"] = "partial"
            save_meta(aid, am)
            linked.append({"album": aid, "tracks": len(track_ids)})

    OUT.write_text(json.dumps({"linked": linked, "created": created, "skipped": skipped}, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({"albums": len(linked), "tracks": len(created), "skipped": len(skipped)}, ensure_ascii=False))
    for x in linked:
        print("+", x["album"], x["tracks"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
