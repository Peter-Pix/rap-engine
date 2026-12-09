#!/usr/bin/env python3
"""
Fáze 1 — cílená oprava špatného labelu Milion+.

Milion+ členové (správně): Yzomandias, Nik Tendo, Hasan, Zayo, Karlo, Konex, Koky.
Cokoli jiného s labelem Milion+ (Viktor Sheen, Robin Zoot, …) je špatně → odstranit.

Dry-run: vypíše. --write: odstraní Milion+ z relations tracků i alb.

Použití:
  python3 scripts/fix-labels-milion.py            # dry-run
  python3 scripts/fix-labels-milion.py --write
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
WRITE = "--write" in sys.argv

MILION_MEMBERS = {"yzomandias", "nik-tendo", "hasan", "zayo", "karlo", "konex", "koky"}


def main():
    entities = json.loads((ROOT / ".content-cache" / "entities.json").read_text())
    # najdi id labelu Milion+
    mil_id = None
    for e in entities.values():
        if e.get("type") == "label" and e.get("title") == "Milion+":
            mil_id = e["id"]
            break
    if not mil_id:
        print("label Milion+ nenalezen")
        return

    removed = 0
    for e in entities.values():
        if e.get("type") not in ("track", "album"):
            continue
        rp = ENT / e["id"] / "relations.json"
        if not rp.exists():
            continue
        rel = json.loads(rp.read_text())
        if mil_id not in rel.get("labels", []):
            continue
        # kdo je primary artist
        pa = rel.get("primaryArtist") or rel.get("artists") or []
        artist_slugs = [entities.get(x, {}).get("slug", "") for x in pa]
        is_member = any(s in MILION_MEMBERS for s in artist_slugs)
        if is_member:
            continue  # správně Milion+
        removed += 1
        titles = [entities.get(x, {}).get("title", "?") for x in pa]
        print(f"  {'✍️' if WRITE else '👀'} {e['type']}: {e['title'][:40]:42s} od {', '.join(titles)[:30]} — mažu Milion+")
        if WRITE:
            rel["labels"] = [x for x in rel.get("labels", []) if x != mil_id]
            rp.write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")

    print(f"\n{'Zapsáno' if WRITE else 'Dry-run'}: {removed} entit s odstraněným špatným Milion+.")


if __name__ == "__main__":
    main()
