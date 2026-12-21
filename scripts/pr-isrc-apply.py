#!/usr/bin/env python3
"""Doplnění chybějících ISRC z vlastních uložených tracklistů (audit 21. 12.).

Pro každý kandidát z 4rap-kandidati-isrc.csv:
  - najde v tracks.json alba záznam se stejnou Deezer URL a ISRC;
  - ověří shodu názvu (normalizovaně) a délky (±3 s, pokud jsou obě známé);
  - bez konfliktu zapíše extraMeta.isrc + isrcSource a doplní zpětnou vazbu
    album→track, pokud chybí.

Default DRY-RUN; --apply zapisuje. Report: reports/pr-isrc-reconciliation.json
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CSV_PATH = ROOT / "reports" / "4rap-kandidati-isrc.csv"
REPORT = ROOT / "reports" / "pr-isrc-reconciliation.json"
TOLERANCE = 3


def norm(s: str) -> str:
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    rows = list(csv.DictReader(CSV_PATH.read_text(encoding="utf-8-sig").splitlines(), delimiter=";"))
    applied: list[dict] = []
    skipped: list[dict] = []

    for row in rows:
        album_id = row["album_id"]
        track_id = row["track_id"]
        isrc = (row.get("kandidat_isrc") or "").strip().upper()
        url = (row.get("shodna_url") or "").strip()
        if not isrc or not url:
            skipped.append({"track": track_id, "reason": "chybí isrc/url"})
            continue

        tdir = ENT / track_id
        meta_path = tdir / "meta.json"
        rel_path = tdir / "relations.json"
        if not meta_path.exists():
            skipped.append({"track": track_id, "reason": "track neexistuje"})
            continue
        meta = json.loads(meta_path.read_text())
        extra = meta.setdefault("extraMeta", {})
        if extra.get("isrc") or meta.get("isrc"):
            skipped.append({"track": track_id, "reason": "už má ISRC"})
            continue

        tracks_path = ENT / album_id / "tracks.json"
        if not tracks_path.exists():
            skipped.append({"track": track_id, "reason": "album bez tracks.json"})
            continue
        tracks = json.loads(tracks_path.read_text()).get("tracks", [])
        match = next((e for e in tracks if str(e.get("link", "")).strip() == url and e.get("isrc")), None)
        if not match:
            skipped.append({"track": track_id, "reason": "v tracks.json není stejná URL s ISRC"})
            continue
        if str(match.get("isrc", "")).strip().upper() != isrc:
            skipped.append({"track": track_id, "reason": f"ISRC nesouhlasí ({match.get('isrc')} vs {isrc})"})
            continue
        t_norm = norm(meta.get("title"))
        m_norm = norm(match.get("title"))
        title_ok = t_norm == m_norm or t_norm.startswith(m_norm) or m_norm.startswith(t_norm)
        if not title_ok:
            skipped.append({"track": track_id, "reason": f"název nesouhlasí ({match.get('title')} vs {meta.get('title')})"})
            continue
        src_dur = match.get("duration_sec")
        own_dur = extra.get("duration") or extra.get("durationSec")
        if isinstance(src_dur, (int, float)) and isinstance(own_dur, (int, float)) and src_dur > 0 and own_dur > 0:
            if abs(int(src_dur) - int(own_dur)) > TOLERANCE:
                skipped.append({"track": track_id, "reason": f"délka nesouhlasí ({own_dur}s vs {src_dur}s)"})
                continue

        edits = [f"isrc {isrc}"]
        extra["isrc"] = isrc
        extra["isrcSource"] = f"tracks.json:{album_id}"
        if args.apply:
            meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")

        # zpětná vazba album→track
        album_rel_path = ENT / album_id / "relations.json"
        if album_rel_path.exists():
            rel = json.loads(album_rel_path.read_text())
            if track_id not in rel.get("tracks", []):
                rel.setdefault("tracks", []).append(track_id)
                edits.append("backlink album→track")
                if args.apply:
                    album_rel_path.write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")

        applied.append({"track": track_id, "album": album_id, "edits": edits})

    report = {"mode": "apply" if args.apply else "dry-run", "applied": len(applied), "skipped": len(skipped), "applied_detail": applied, "skipped_detail": skipped}
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"mode": report["mode"], "applied": len(applied), "skipped": len(skipped)}, ensure_ascii=False))
    for s in skipped[:10]:
        print("SKIP", s["track"], s["reason"])
    if not args.apply:
        print("DRY-RUN — pro zápis použij --apply")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
