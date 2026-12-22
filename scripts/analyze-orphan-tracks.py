#!/usr/bin/env python3
"""Analýza orphan tracků: linkable vs duplicate vs archive.

Read-only. Výstup: reports/orphan-tracks-analysis.json + .md
"""
from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
INBOUND = ROOT / ".content-cache" / "inbound.json"
OUT_JSON = ROOT / "reports" / "orphan-tracks-analysis.json"
OUT_MD = ROOT / "reports" / "orphan-tracks-analysis.md"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def meta(eid: str) -> dict:
    p = ENT / eid / "meta.json"
    return json.loads(p.read_text()) if p.exists() else {}


def rel(eid: str) -> dict:
    p = ENT / eid / "relations.json"
    return json.loads(p.read_text()) if p.exists() else {}


def main() -> int:
    cache = json.loads(CACHE.read_text())
    inbound = json.loads(INBOUND.read_text())
    albums = [eid for eid, e in cache.items() if e.get("type") == "album"]
    artist_albums = {}
    for eid, e in cache.items():
        if e.get("type") == "artist":
            artist_albums[eid] = rel(eid).get("albums") or []
    album_titles = {}
    album_track_sigs = {}
    for aid in albums:
        rows = []
        tp = ENT / aid / "tracks.json"
        if tp.exists():
            try:
                rows = json.loads(tp.read_text()).get("tracks") or []
            except Exception:
                rows = []
        album_titles[aid] = {norm(r.get("title")) for r in rows}
        sigs = set()
        ar = rel(aid)
        for tid in ar.get("tracks") or []:
            t = cache.get(tid)
            if t:
                sigs.add((norm(t.get("title")), tuple(sorted((t.get("outbound") or {}).get("HAS_ARTIST") or []))))
        album_track_sigs[aid] = sigs

    orphans = [
        eid for eid, e in cache.items()
        if e.get("type") == "track" and not (rel(eid).get("belongsToAlbum"))
    ]
    results = []
    for tid in orphans:
        m, r = meta(tid), rel(tid)
        artists = r.get("primaryArtist") or []
        title = m.get("title") or ""
        ntitle = norm(title)
        em = m.get("extraMeta") or {}
        sig = (ntitle, tuple(sorted(artists)))
        candidates = []
        if artists:
            for art in artists:
                for aid in artist_albums.get(art, []):
                    if ntitle and ntitle in album_titles.get(aid, set()):
                        candidates.append(aid)
        if not candidates and ntitle:
            # globální fallback: unikátní album s titulem
            candidates = [aid for aid in albums if ntitle in album_titles.get(aid, set())]
        candidates = sorted(set(candidates))
        duplicate = any(sig in album_track_sigs.get(aid, set()) for aid in candidates)
        refs = inbound.get(tid) or []
        results.append({
            "track": tid,
            "title": title,
            "artists": artists,
            "candidates": candidates,
            "duplicate": duplicate,
            "inbound": len(refs),
            "content": len(cache[tid].get("content") or ""),
            "sources": em.get("sources") or [],
            "generatedFrom": em.get("generatedFrom") or em.get("sourceFormat"),
        })

    linkable = [x for x in results if len(x["candidates"]) == 1 and not x["duplicate"] and x["artists"]]
    dupes = [x for x in results if x["duplicate"]]
    ambiguous = [x for x in results if len(x["candidates"]) > 1]
    no_candidate = [x for x in results if not x["candidates"]]
    referenced = [x for x in results if x["inbound"] > 0]
    no_artist = [x for x in results if not x["artists"] and not x["candidates"]]

    report = {
        "total": len(results),
        "linkable": len(linkable),
        "duplicate": len(dupes),
        "ambiguous": len(ambiguous),
        "noCandidate": len(no_candidate),
        "referenced": len(referenced),
        "noArtist": len(no_artist),
        "sources": dict(Counter((x["generatedFrom"] or "unknown") for x in results)),
        "samples": {
            "linkable": linkable[:20],
            "duplicate": dupes[:20],
            "noCandidate": no_candidate[:20],
        },
    }
    OUT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    lines = [
        "# Orphan tracky — analýza (22. 12. 2026)", "",
        f"- celkem: **{len(results)}**",
        f"- jednoznačně dolinkovatelné: **{len(linkable)}**",
        f"- duplicity už v albu: **{len(dupes)}**",
        f"- více kandidátů: **{len(ambiguous)}**",
        f"- bez kandidáta: **{len(no_candidate)}**",
        f"- s inbound odkazy (claims apod.): **{len(referenced)}**",
        f"- bez interpreta i alba: **{len(no_artist)}**",
        "", "## Zdroje", "",
    ]
    for k, v in report["sources"].items():
        lines.append(f"- {k}: {v}")
    lines += ["", "## Vzorky", ""]
    for key in ("linkable", "duplicate", "noCandidate"):
        lines.append(f"### {key}")
        for x in report["samples"][key][:10]:
            lines.append(f"- {x['track']} — {x['title']} (alba: {x['candidates']}, inbound {x['inbound']})")
        lines.append("")
    OUT_MD.write_text("\n".join(lines) + "\n")
    print(json.dumps({k: report[k] for k in ("total", "linkable", "duplicate", "ambiguous", "noCandidate", "referenced", "noArtist")}, ensure_ascii=False))
    print("sources:", report["sources"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
