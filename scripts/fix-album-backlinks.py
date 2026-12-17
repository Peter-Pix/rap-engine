#!/usr/bin/env python3
"""Doplní chybějící belongsToAlbum zpětné vazby u skladeb, které album uvádí.

Vazba album→track je pravda, ale track nemá zpětný odkaz — stránky a statistiky
pak ukazují neúplnou diskografii. Skript jen přidává chybějící odkaz, nikdy
neodstraňuje. Default DRY-RUN, --apply zapisuje.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    fixes: list[dict] = []
    for album_dir in sorted(ENT.glob("album_*")):
        rel_path = album_dir / "relations.json"
        if not rel_path.exists():
            continue
        try:
            rel = json.loads(rel_path.read_text())
        except Exception:
            continue
        tracks = rel.get("tracks")
        if not isinstance(tracks, list):
            continue
        album_id = album_dir.name
        for track_id in tracks:
            if not isinstance(track_id, str):
                continue
            tdir = ENT / track_id
            trel_path = tdir / "relations.json"
            if not trel_path.exists():
                continue
            try:
                trel = json.loads(trel_path.read_text())
            except Exception:
                continue
            back = trel.get("belongsToAlbum")
            if not isinstance(back, list):
                trel["belongsToAlbum"] = [album_id]
                fixes.append({"track": track_id, "album": album_id})
            elif album_id not in back:
                back.append(album_id)
                fixes.append({"track": track_id, "album": album_id})
            else:
                continue
            if args.apply:
                trel_path.write_text(json.dumps(trel, ensure_ascii=False, indent=2) + "\n")

    fixes.sort(key=lambda x: (x["album"], x["track"]))
    print(json.dumps({"mode": "apply" if args.apply else "dry-run", "fixes": len(fixes)}, ensure_ascii=False))
    for f in fixes:
        print(f["album"], "<-", f["track"])
    if not args.apply:
        print("DRY-RUN — pro zápis použij --apply")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
