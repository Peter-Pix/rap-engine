#!/usr/bin/env python3
"""PR3 — rekonstrukce devíti souběžných případů z auditu (vazba + Main + datum).

Pro každé album:
  - doplní chybějící Main interprety do relations.artists (shoda jména s entitou);
  - doplní album→track vazby, které už má track na straně belongsToAlbum
    (a titul sedí na pozici v tracks.json; bez tracklistu přidá s flagem);
  - seřadí relations.tracks podle pozic v tracks.json;
  - opraví publishedAt z release_date, jen když se rok shoduje (jinak flag);
  - srovná meta.trackCount s délkou tracks.json.

Default DRY-RUN. --apply zapisuje. Report: reports/pr3-reconciliation.json
"""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
REPORT = ROOT / "reports" / "pr3-reconciliation.json"

# Devět souběžných případů (vazba + jméno Main + datum) z 4rap-kontrola-alb.csv
NINE = [
    "album_done",
    "album_fifa-street",
    "album_goldkid",
    "album_j-eden-e-g3n",
    "album_kruhy-vlny",
    "album_painkillers",
    "album_roadtrip",
    "album_boomerang",
    "album_panorama",
]


def norm(s: str) -> str:
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()


def compact(s: str) -> str:
    """Bez mezer a interpunkce — 'P T K' == 'PTK'."""
    return re.sub(r"[^a-z0-9]", "", norm(s))


def split_names(name: str) -> list[str]:
    parts = re.split(r"\s*&\s*|\s+a\s+|\s+feat\.?\s+", str(name), flags=re.I)
    return [p.strip() for p in parts if p.strip()]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    cache = json.loads(CACHE.read_text())
    # index: normalized title → artist id
    artists = {norm(e["title"]): eid for eid, e in cache.items() if e.get("type") == "artist"}
    artists_compact = {compact(e["title"]): eid for eid, e in cache.items() if e.get("type") == "artist"}

    changes: list[dict] = []
    flags: list[dict] = []

    for album_id in NINE:
        d = ENT / album_id
        rel_path = d / "relations.json"
        meta_path = d / "meta.json"
        tracks_path = d / "tracks.json"
        if not rel_path.exists() or not meta_path.exists():
            flags.append({"album": album_id, "note": "chybí relations/meta"})
            continue
        rel = json.loads(rel_path.read_text())
        meta = json.loads(meta_path.read_text())
        edits: list[str] = []

        tracks_data = None
        positions: dict[str, int] = {}
        main_names: list[str] = []
        if tracks_path.exists():
            try:
                tracks_data = json.loads(tracks_path.read_text())
                for entry in tracks_data.get("tracks", []):
                    title = entry.get("title")
                    if title:
                        positions.setdefault(norm(title), int(entry.get("position") or 0))
                for c in tracks_data.get("contributors", []):
                    if str(c.get("role", "")).lower() == "main":
                        main_names.extend(split_names(c.get("name", "")))
            except Exception as e:
                flags.append({"album": album_id, "note": f"tracks.json nečitelný: {e}"})

        # ── Main interpreti ──
        for name in main_names:
            artist_id = artists.get(norm(name)) or artists_compact.get(compact(name))
            if not artist_id:
                flags.append({"album": album_id, "note": f"Main '{name}' nemá shodu mezi artisty"})
                continue
            if artist_id not in rel.get("artists", []):
                rel.setdefault("artists", []).append(artist_id)
                edits.append(f"artist +{name} ({artist_id})")

        # ── Vazby track→album, které album nemá zpět ──
        album_tracks = set(rel.get("tracks", []))
        for track_id, track in cache.items():
            if track.get("type") != "track":
                continue
            if album_id not in (track.get("outbound") or {}).get("BELONGS_TO_ALBUM", []):
                continue
            if track_id in album_tracks:
                continue
            title = norm(track.get("title", ""))
            position = positions.get(title)
            if positions and position is None:
                # 'ROOFTOP (feat. D.Kop)' vs pozice 'ROOFTOP'
                match = next((pos for pos in positions if pos.startswith(title) or title.startswith(pos)), None)
                position = positions.get(match) if match else None
            if positions and position is None:
                flags.append({"album": album_id, "note": f"track {track_id} má belongsToAlbum, ale titul nesedí na pozici v tracks.json"})
                continue
            rel.setdefault("tracks", []).append(track_id)
            edits.append(f"track +{track_id}")
            if not positions:
                flags.append({"album": album_id, "note": f"track {track_id} přidán bez tracklistu (track strana je jediný důkaz)"})

        # ── Pořadí podle pozic ──
        if positions:
            def position_of(tid: str) -> int:
                t = norm(cache.get(tid, {}).get("title", ""))
                p = positions.get(t)
                if p is None:
                    match = next((pos for pos in positions if pos.startswith(t) or t.startswith(pos)), None)
                    p = positions.get(match) if match else None
                return p if p is not None else 10**6
            rel["tracks"] = sorted(rel.get("tracks", []), key=lambda tid: (position_of(tid), rel.get("tracks", []).index(tid)))

        # ── Datum ──
        release_date = tracks_data.get("release_date") if tracks_data else None
        if release_date and re.match(r"^\d{4}-\d{2}-\d{2}$", str(release_date)):
            meta_year = str(meta.get("year") or meta.get("publishedAt", "")[:4])
            if str(release_date)[:4] == meta_year:
                old_date = meta.get("publishedAt")
                if old_date != release_date:
                    meta["publishedAt"] = release_date
                    edits.append(f"publishedAt {old_date}→{release_date}")
            else:
                flags.append({"album": album_id, "note": f"release_date {release_date} je jiný rok než meta {meta_year} — nechávám (možná reedice)"})

        # ── trackCount ──
        if tracks_data and isinstance(tracks_data.get("tracks"), list):
            n = len(tracks_data["tracks"])
            if meta.get("trackCount") != n:
                meta["trackCount"] = n
                edits.append(f"trackCount {meta.get('trackCount')}→{n}")

        if edits:
            changes.append({"album": album_id, "edits": edits})
            if args.apply:
                rel_path.write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
                meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")

    summary = {"mode": "apply" if args.apply else "dry-run", "albums_changed": len(changes), "changes": changes, "flags": flags}
    REPORT.parent.mkdir(exist_ok=True)
    REPORT.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"mode": summary["mode"], "albums_changed": len(changes), "flags": len(flags)}, ensure_ascii=False))
    for c in changes:
        print(c["album"], "; ".join(c["edits"]))
    for f in flags:
        print("FLAG", f["album"], f["note"])
    if not args.apply:
        print("DRY-RUN — pro zápis použij --apply")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
