#!/usr/bin/env python3
"""Archiv zahraničních hostů bez alba (triage kandidáti).

Odstraní entity i všechny odkazy; záloha do .backups/archived-foreign-artists-20261222/
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
TRIAGE = ROOT / "reports" / "new-artists-triage.json"
BACKUP = ROOT / ".backups" / "archived-foreign-artists-20261222"
OUT = ROOT / "reports" / "archived-foreign-artists.json"
PROTECTED_RELATIONS = {"saidBy", "interviewee"}


def rel(eid: str) -> dict:
    p = ENT / eid / "relations.json"
    return json.loads(p.read_text()) if p.exists() else {}


def main() -> int:
    triage = json.loads(TRIAGE.read_text())
    candidates = [c["id"] for c in triage.get("candidates", [])]
    BACKUP.mkdir(parents=True, exist_ok=True)

    protected = set()
    for d in ENT.iterdir():
        rp = d / "relations.json"
        if not rp.exists():
            continue
        try:
            r = json.loads(rp.read_text())
        except Exception:
            continue
        for key in PROTECTED_RELATIONS:
            for target in r.get(key) or []:
                if target in candidates:
                    protected.add(target)
        # Track, kde je kandidát jediným primaryArtist, nesmí zůstat bez interpreta
        pa = r.get("primaryArtist") or []
        if len(pa) == 1 and pa[0] in candidates:
            protected.add(pa[0])
    archive = [x for x in candidates if x not in protected]
    removed_refs = 0
    for eid in archive:
        d = ENT / eid
        if not d.exists():
            continue
        shutil.copytree(d, BACKUP / eid, dirs_exist_ok=True)
        shutil.rmtree(d)
    for d in ENT.iterdir():
        rp = d / "relations.json"
        if not rp.exists():
            continue
        r = json.loads(rp.read_text())
        changed = False
        for key, vals in list(r.items()):
            if not isinstance(vals, list):
                continue
            new = [v for v in vals if v not in archive]
            if len(new) != len(vals):
                removed_refs += len(vals) - len(new)
                r[key] = new
                changed = True
        if changed:
            rp.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")
    report = {"candidates": len(candidates), "archived": len(archive), "protected": sorted(protected), "removedRefs": removed_refs, "archivedIds": archive}
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({k: report[k] for k in ("candidates", "archived", "protected", "removedRefs")}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
