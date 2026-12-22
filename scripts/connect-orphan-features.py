#!/usr/bin/env python3
"""Dopojištění featuring kreditů z cached Discogs releasů na tracky alb.

Cíl: žádný nový interpret nezůstane orphan, pokud má doložený featuring.
"""
from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
CACHE_HTTP = Path("/tmp/4rap-discogs-cache")
OUT = ROOT / "reports" / "connect-orphan-features.json"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def clean(s: str) -> str:
    return re.sub(r"\s*\(\d+\)\s*$", "", str(s or "")).strip()


def rel(eid: str) -> dict:
    p = ENT / eid / "relations.json"
    return json.loads(p.read_text()) if p.exists() else {}


def main() -> int:
    cache = json.loads(CACHE.read_text())
    # jmenný index
    by_name = {}
    for eid, e in cache.items():
        if e.get("type") not in ("artist", "producer", "collective"):
            continue
        names = [e.get("title")]
        em = e.get("extraMeta") or {}
        names += list(em.get("aliases") or []) + list(em.get("nameVariations") or []) + [em.get("realName")]
        for n in names:
            if n:
                by_name.setdefault(norm(clean(n)), eid)

    album_by_release = {}
    for eid, e in cache.items():
        if e.get("type") != "album":
            continue
        rid = (e.get("extraMeta") or {}).get("discogsReleaseId")
        if rid:
            album_by_release[str(rid)] = eid

    applied = []
    unresolved = Counter()
    for p in CACHE_HTTP.glob("*releases_*.json"):
        try:
            d = json.loads(p.read_text())
        except Exception:
            continue
        if not isinstance(d, dict):
            continue
        rid = str(d.get("id") or "")
        album_id = album_by_release.get(rid)
        if not album_id:
            continue
        ar = rel(album_id)
        tracks = [cache[t] for t in (ar.get("tracks") or []) if t in cache]
        rows = [t for t in d.get("tracklist") or [] if t.get("type_") == "track"]
        for i, row in enumerate(rows):
            # najdi track
            target = None
            title = norm(row.get("title", ""))
            for t in tracks:
                if title and norm(t.get("title", "")) == title:
                    target = t
                    break
            if target is None and 0 <= i < len(tracks):
                target = tracks[i]
            if target is None:
                continue
            for a in row.get("extraartists") or []:
                if "featuring" not in str(a.get("role", "")).lower():
                    continue
                name = clean(a.get("anv") or a.get("name"))
                eid = by_name.get(norm(name))
                if not eid:
                    unresolved[name] += 1
                    continue
                tr = rel(target["id"])
                arr = tr.setdefault("featuring", [])
                if eid not in arr:
                    arr.append(eid)
                    (ENT / target["id"] / "relations.json").write_text(json.dumps(tr, ensure_ascii=False, indent=2) + "\n")
                    applied.append({"album": album_id, "track": target["id"], "artist": eid, "name": name})
    OUT.write_text(json.dumps({"applied": applied, "unresolved": unresolved.most_common()}, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({"applied": len(applied), "unresolved": len(unresolved)}, ensure_ascii=False))
    for x in applied[:10]:
        print("+", x["track"], "<-", x["name"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
