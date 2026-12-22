#!/usr/bin/env python3
"""Aplikuje noindex na tenké stránky (content < 400 znaků).

Typy: artist, producer, label, album, track.
Nastavuje extraMeta.noindex=true + noindexReason.
"""
from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
OUT = ROOT / "reports" / "thin-noindex.json"
TYPES = {"artist", "producer", "label", "album", "track"}
THRESHOLD = 400


def main() -> int:
    cache = json.loads(CACHE.read_text())
    changed = Counter()
    total = Counter()
    for eid, e in cache.items():
        t = e.get("type")
        if t not in TYPES:
            continue
        total[t] += 1
        if len(e.get("content") or "") >= THRESHOLD:
            continue
        em = (e.get("extraMeta") or {})
        if em.get("noindex") is True or em.get("isStub") is True:
            continue
        mp = ENT / eid / "meta.json"
        if not mp.exists():
            continue
        m = json.loads(mp.read_text())
        meta = m.setdefault("extraMeta", {})
        meta["noindex"] = True
        meta["noindexReason"] = f"thin content (<{THRESHOLD})"
        mp.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
        changed[t] += 1
    report = {"threshold": THRESHOLD, "total": dict(total), "newlyNoindexed": dict(changed)}
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(report, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
