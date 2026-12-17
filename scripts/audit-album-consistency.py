#!/usr/bin/env python3
"""Neinvazivní audit konzistence alb nad .content-cache/entities.json.

Neodstraňuje ani nepřepisuje data. Duplicity hlásí jen při shodě normalizovaného
názvu a množiny primárních interpretů v rámci jednoho alba; remixy či různí
interpreti tak nejsou automaticky označeni jako duplikáty.
"""
from __future__ import annotations

import argparse
import collections
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".content-cache" / "entities.json"


def normalize(value: str) -> str:
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", ascii_value.lower()).strip()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", type=Path, help="Zapsat kompletní JSON report")
    parser.add_argument("--fail-on-errors", action="store_true")
    args = parser.parse_args()

    entities = json.loads(CACHE.read_text())
    issues: list[dict] = []

    for album_id, album in entities.items():
        if album.get("type") != "album":
            continue
        track_ids = (album.get("outbound") or {}).get("HAS_TRACK") or []
        tracks = [entities[track_id] for track_id in track_ids if track_id in entities]
        url = f"/alba/{album.get('slug')}"

        if len(track_ids) != len(set(track_ids)):
            issues.append({"severity": "error", "kind": "duplicate-track-id", "album": album_id, "url": url, "trackIds": track_ids})

        groups: dict[tuple[str, tuple[str, ...]], list[dict]] = collections.defaultdict(list)
        for track in tracks:
            artists = tuple(sorted(set((track.get("outbound") or {}).get("HAS_ARTIST") or [])))
            groups[(normalize(track.get("title", "")), artists)].append(track)

        duplicate_groups = [group for (title, _artists), group in groups.items() if title and len(group) > 1]
        if duplicate_groups:
            issues.append({
                "severity": "error",
                "kind": "duplicate-title-and-artist",
                "album": album_id,
                "url": url,
                "trackCount": len(track_ids),
                "duplicates": [
                    {"title": group[0].get("title"), "ids": [track["id"] for track in group]}
                    for group in duplicate_groups
                ],
            })

        text = " ".join([album.get("description") or "", album.get("content") or ""])
        # Jen explicitní počet vlastních skladeb. Nechytat „o 2 skladby více"
        # ani počty podobných alb v redakčním textu.
        count_patterns = [
            r"Počet skladeb:\*\*\s*(\d+)",
            r"\bobsahuje(?:\s+celkem)?\s*\**(\d+)\s+(?:skladeb|skladby|skladba)\b",
            r":\s*(\d+)\s+(?:skladeb|skladby|skladba)\.",
        ]
        declared_counts = {
            int(match)
            for pattern in count_patterns
            for match in re.findall(pattern, text, re.IGNORECASE)
        }
        if declared_counts and any(count != len(track_ids) for count in declared_counts):
            issues.append({
                "severity": "error",
                "kind": "declared-track-count-mismatch",
                "album": album_id,
                "url": url,
                "declared": sorted(declared_counts),
                "actual": len(track_ids),
            })

        durations = [(track.get("extraMeta") or {}).get("duration") for track in tracks]
        known_durations = [value for value in durations if isinstance(value, (int, float)) and value > 0]
        if tracks and len(known_durations) < len(tracks):
            issues.append({
                "severity": "info",
                "kind": "incomplete-durations",
                "album": album_id,
                "url": url,
                "known": len(known_durations),
                "tracks": len(tracks),
            })

        if str(album.get("publishedAt") or "").endswith("-01-01"):
            issues.append({"severity": "info", "kind": "year-only-date", "album": album_id, "url": url, "publishedAt": album.get("publishedAt")})

    errors = sum(issue["severity"] == "error" for issue in issues)
    report = {
        "albums": sum(entity.get("type") == "album" for entity in entities.values()),
        "summary": {
            "errors": errors,
            "info": len(issues) - errors,
            "albumsWithErrors": len({issue["album"] for issue in issues if issue["severity"] == "error"}),
        },
        "issues": issues,
    }

    if args.write:
        args.write.parent.mkdir(parents=True, exist_ok=True)
        args.write.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")

    print(json.dumps(report["summary"], ensure_ascii=False))
    for issue in issues:
        if issue["severity"] == "error":
            print(f"{issue['kind']}: {issue['url']} ({issue['album']})")

    return 1 if args.fail_on_errors and errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
