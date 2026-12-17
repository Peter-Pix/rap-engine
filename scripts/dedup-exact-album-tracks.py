#!/usr/bin/env python3
"""Bezpečný merge přesných duplicit skladeb uvnitř jednoho alba.

Default je DRY-RUN. --apply přesune duplicitní složky do .backups (ne maže).
Kanonizuje pouze stejný normalizovaný název + stejné primární interprety.
Konflikty v nenulové délce, ISRC nebo plném datu publikace přeskočí.
"""
from __future__ import annotations

import argparse
import collections
import datetime
import json
import re
import shutil
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTITIES = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
REPORT = ROOT / "reports" / "exact-album-track-dedup.json"


def norm(value: str) -> str:
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "", ascii_value.lower())


def load(eid: str, filename: str) -> dict:
    return json.loads((ENTITIES / eid / filename).read_text())


def save(eid: str, filename: str, data: dict) -> None:
    (ENTITIES / eid / filename).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def nonempty_meta(meta: dict, key: str):
    value = (meta.get("extraMeta") or {}).get(key)
    return value if value not in (None, "", 0) else None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="Zapsat merge a přesunout duplicity do .backups")
    args = parser.parse_args()
    entities = json.loads(CACHE.read_text())
    groups: dict[tuple[str, str], list[str]] = collections.defaultdict(list)

    for album_id, album in entities.items():
        if album.get("type") != "album":
            continue
        by_signature: dict[tuple[str, tuple[str, ...]], list[str]] = collections.defaultdict(list)
        for track_id in (album.get("outbound") or {}).get("HAS_TRACK") or []:
            track = entities.get(track_id)
            if not track:
                continue
            artists = tuple(sorted(set((track.get("outbound") or {}).get("HAS_ARTIST") or [])))
            by_signature[(norm(track.get("title", "")), artists)].append(track_id)
        for (title, artists), ids in by_signature.items():
            if title and artists and len(ids) > 1:
                groups[(title, ",".join(artists))].extend(ids)

    plans = []
    skipped = []
    seen: dict[str, str] = {}
    for (title, artists), ids in groups.items():
        ids = sorted(set(ids))
        canonical = sorted(ids, key=lambda value: (len(value), value))[0]
        duplicates = [value for value in ids if value != canonical]
        if any(value in seen and seen[value] != canonical for value in duplicates):
            skipped.append({"title": title, "ids": ids, "reason": "conflicting canonical across albums"})
            continue
        canonical_meta = load(canonical, "meta.json")
        conflict = None
        for duplicate in duplicates:
            duplicate_meta = load(duplicate, "meta.json")
            for key in ("duration", "isrc"):
                a, b = nonempty_meta(canonical_meta, key), nonempty_meta(duplicate_meta, key)
                if a and b and a != b:
                    conflict = f"different {key}: {a} vs {b}"
            a, b = canonical_meta.get("publishedAt"), duplicate_meta.get("publishedAt")
            if a and b and a != b and not (a.endswith("-01-01") or b.endswith("-01-01")):
                conflict = f"different publishedAt: {a} vs {b}"
        if conflict:
            skipped.append({"title": title, "ids": ids, "reason": conflict})
            continue
        for duplicate in duplicates:
            seen[duplicate] = canonical
        plans.append({"title": title, "artists": artists, "canonical": canonical, "duplicates": duplicates})

    duplicate_count = sum(len(plan["duplicates"]) for plan in plans)
    report = {"mode": "apply" if args.apply else "dry-run", "groups": len(plans), "duplicates": duplicate_count, "plans": plans, "skipped": skipped}
    REPORT.parent.mkdir(exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"mode": report["mode"], "groups": len(plans), "duplicates": duplicate_count, "skipped": len(skipped)}, ensure_ascii=False))
    for plan in plans:
        print(f"{plan['canonical']} <= {', '.join(plan['duplicates'])}")
    for skip in skipped:
        print("SKIP", skip)
    if not args.apply:
        print("DRY-RUN: pro zápis použij --apply; duplicity se přesunou do .backups")
        return 0

    backup = ROOT / ".backups" / "exact-album-track-dedup" / datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    for plan in plans:
        canonical = plan["canonical"]
        canonical_meta = load(canonical, "meta.json")
        canonical_relations = load(canonical, "relations.json")
        canonical_content_path = ENTITIES / canonical / "entity.mdx"
        for duplicate in plan["duplicates"]:
            duplicate_meta = load(duplicate, "meta.json")
            # Doplň jen prázdná metadata; konfliktní hodnoty už byly přeskočeny.
            target_em = canonical_meta.setdefault("extraMeta", {})
            for key, value in (duplicate_meta.get("extraMeta") or {}).items():
                if key == "sources" and isinstance(value, list):
                    target_em["sources"] = list(dict.fromkeys([*(target_em.get("sources") or []), *value]))
                elif key not in target_em or target_em[key] in (None, "", 0, []):
                    target_em[key] = value
            duplicate_relations = load(duplicate, "relations.json")
            for key, values in duplicate_relations.items():
                if isinstance(values, list):
                    canonical_relations[key] = list(dict.fromkeys([*(canonical_relations.get(key) or []), *values]))
            duplicate_content_path = ENTITIES / duplicate / "entity.mdx"
            if duplicate_content_path.exists() and duplicate_content_path.stat().st_size > canonical_content_path.stat().st_size:
                canonical_content_path.write_text(duplicate_content_path.read_text())
        save(canonical, "meta.json", canonical_meta)
        save(canonical, "relations.json", canonical_relations)

    # Přepiš vazby všude mimo složky, které se hned přesunou do backupu.
    for relation_path in ENTITIES.glob("*/relations.json"):
        data = json.loads(relation_path.read_text())
        changed = False
        for key, values in list(data.items()):
            if not isinstance(values, list):
                continue
            rewritten = [seen.get(value, value) for value in values]
            rewritten = list(dict.fromkeys(rewritten))
            if rewritten != values:
                data[key] = rewritten
                changed = True
        if changed:
            relation_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")

    for plan in plans:
        for duplicate in plan["duplicates"]:
            destination = backup / duplicate
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(ENTITIES / duplicate), str(destination))
    print(f"APPLIED: {duplicate_count} duplicit přesunuto do {backup}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
