#!/usr/bin/env python3
"""Dočistění orphan tracků: link jednoznačných, archiv zbytku.

Záloha archivovaných do .backups/archived-orphan-tracks-20261222/
"""
from __future__ import annotations

import json
import re
import shutil
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
INBOUND = ROOT / ".content-cache" / "inbound.json"
ANALYSIS = ROOT / "reports" / "orphan-tracks-analysis.json"
BACKUP = ROOT / ".backups" / "archived-orphan-tracks-20261222"
OUT = ROOT / "reports" / "orphan-tracks-cleanup.json"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def rel(eid: str) -> dict:
    p = ENT / eid / "relations.json"
    return json.loads(p.read_text()) if p.exists() else {}


def save_rel(eid: str, r: dict) -> None:
    (ENT / eid / "relations.json").write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")


def main() -> int:
    cache = json.loads(CACHE.read_text())
    inbound = json.loads(INBOUND.read_text())
    analysis = json.loads(ANALYSIS.read_text())
    BACKUP.mkdir(parents=True, exist_ok=True)

    albums = [eid for eid, e in cache.items() if e.get("type") == "album"]
    album_titles = {}
    for aid in albums:
        tp = ENT / aid / "tracks.json"
        rows = []
        if tp.exists():
            try:
                rows = json.loads(tp.read_text()).get("tracks") or []
            except Exception:
                rows = []
        album_titles[aid] = {norm(r.get("title")) for r in rows}
    artist_albums = {eid: (rel(eid).get("albums") or []) for eid, e in cache.items() if e.get("type") == "artist"}

    linked = []
    archived = []
    kept = []
    for item in analysis.get("samples", {}).get("linkable", []):
        pass  # jen vzorek, plný seznam níže z cache

    # znovu projít všechny orphan tracky
    orphans = [eid for eid, e in cache.items() if e.get("type") == "track" and not (rel(eid).get("belongsToAlbum"))]
    for tid in orphans:
        r = rel(tid)
        m = json.loads((ENT / tid / "meta.json").read_text())
        title = m.get("title") or ""
        ntitle = norm(title)
        artists = r.get("primaryArtist") or []
        # kandidáti pouze z alb interpreta (přesnější)
        cand = []
        for art in artists:
            for aid in artist_albums.get(art, []):
                if ntitle and ntitle in album_titles.get(aid, set()):
                    cand.append(aid)
        cand = sorted(set(cand))
        if len(cand) == 1:
            # zkontrolovat duplicitní signaturu v albu
            aid = cand[0]
            sig = (ntitle, tuple(sorted(artists)))
            dupe = False
            for existing in rel(aid).get("tracks") or []:
                t = cache.get(existing)
                if t and (norm(t.get("title")), tuple(sorted((t.get("outbound") or {}).get("HAS_ARTIST") or []))) == sig:
                    dupe = True
                    break
            if not dupe:
                rel_t = rel(tid)
                rel_t["belongsToAlbum"] = [aid]
                save_rel(tid, rel_t)
                ar = rel(aid)
                arr = ar.setdefault("tracks", [])
                if tid not in arr:
                    arr.append(tid)
                    save_rel(aid, ar)
                linked.append({"track": tid, "album": aid, "title": title})
                continue
        if inbound.get(tid):
            kept.append({"track": tid, "title": title, "inbound": len(inbound.get(tid) or [])})
            continue
        d = ENT / tid
        if d.exists():
            shutil.copytree(d, BACKUP / tid, dirs_exist_ok=True)
            shutil.rmtree(d)
        archived.append({"track": tid, "title": title})

    report = {"linked": linked, "archived": archived, "kept": kept}
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({"linked": len(linked), "archived": len(archived), "kept": len(kept)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
