#!/usr/bin/env python3
"""Oprava image cest /images/alba/ → /images/albums/ u tracků (legacy import bug).

177 entit má obraz na neexistujícím adresáři images/alba (správný je images/albums)
→ detaily skladeb dělají 404. Skript přepíše cestu, jen když cílový soubor
v public/images/albums existuje; jinak image odstraní. Default DRY-RUN.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
PUBLIC = ROOT / "public" / "images" / "albums"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    fixes: list[dict] = []
    for meta_path in sorted(ENT.glob("*/meta.json")):
        try:
            meta = json.loads(meta_path.read_text())
        except Exception:
            continue
        image = meta.get("image")
        if not isinstance(image, str) or not image.startswith("/images/alba/"):
            continue
        slug = image.split("/images/alba/", 1)[1]
        target = PUBLIC / slug
        if target.exists():
            fixed = f"/images/albums/{slug}"
        else:
            fixed = None
        fixes.append({"entity": meta_path.parent.name, "from": image, "to": fixed})
        if args.apply:
            if fixed:
                meta["image"] = fixed
            else:
                meta.pop("image", None)
            meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")

    print(json.dumps({"mode": "apply" if args.apply else "dry-run", "fixes": len(fixes)}, ensure_ascii=False))
    for f in fixes[:12]:
        print(f["entity"], f["from"], "→", f["to"])
    if not args.apply:
        print("DRY-RUN — pro zápis použij --apply")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
