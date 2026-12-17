#!/usr/bin/env python3
"""Hojení albových hlaviček MDX ze schválených tracklistů.

Problém z auditu: importéry zapsaly do entity.mdx hodnoty (UPC, počet skladeb,
délka, obal) z tracks.rejected.json — tedy z odmítnutého alba jiného interpreta.
Tento skript opraví hlavičku POUZE podle schváleného tracks.json, a jen tam,
kde se strukturované zdroje shodují. Nic neodhaduje, chybějící hodnoty maže.

Default je DRY-RUN. --apply zapisuje.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
REPORT = ROOT / "reports" / "album-header-reconciliation.json"

HEADER_RE = re.compile(r"^> \*\*Interpret:\*\*.*$", re.M)
COUNT_RE = re.compile(r"\*\*Počet skladeb:\*\*\s*(\d+)")
DUR_RE = re.compile(r"\*\*Délka:\*\*\s*(\d+)\s*min")
COVER_RE = re.compile(r"\[Cover\]\(([^)]*)\)")


def minutes(sec):
    return round(int(sec) / 60)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    changes: list[dict] = []
    skipped: list[dict] = []

    for d in sorted(ENT.glob("album_*")):
        mdx = d / "entity.mdx"
        tracks = d / "tracks.json"
        rejected = d / "tracks.rejected.json"
        rel = d / "relations.json"
        meta = d / "meta.json"
        if not mdx.exists():
            continue

        # Album bez schváleného tracklistu: sporné hodnoty jen skryjeme.
        if not tracks.exists():
            txt = mdx.read_text()
            original = txt
            rej = {}
            if rejected.exists():
                try:
                    rej = json.loads(rejected.read_text())
                except Exception:
                    pass
            edits = []
            rej_upc = str(rej.get("upc") or "").strip()
            if len(rej_upc) >= 8 and rej_upc in txt:
                txt = re.sub(rf"\s*·\s*\*\*UPC:\*\*\s*{rej_upc}", "", txt)
                edits.append("upc rejected removed (no accepted source)")
            if isinstance(rej.get("total_tracks"), int):
                match = COUNT_RE.search(txt)
                if match and int(match.group(1)) == rej["total_tracks"]:
                    txt = COUNT_RE.sub("", txt, count=1)
                    txt = txt.replace(" ·  ", " · ").replace("  · ", " · ")
                    edits.append("count disputed removed (no accepted source)")
            if isinstance(rej.get("total_duration_sec"), int) and rej["total_duration_sec"] > 0:
                match = DUR_RE.search(txt)
                rej_min = int(rej["total_duration_sec"] // 60)
                if match and int(match.group(1)) == rej_min:
                    txt = DUR_RE.sub("", txt, count=1)
                    txt = txt.replace(" ·  ", " · ").replace("  · ", " · ")
                    edits.append("dur disputed removed (no accepted source)")
            rej_cover = str(rej.get("cover_xl") or "")
            if rej_cover and rej_cover in txt:
                txt = COVER_RE.sub("", txt, count=1)
                txt = txt.replace(" ·  ", " · ")
                edits.append("cover rejected removed")
            if txt != original:
                changes.append({"album": d.name, "edits": edits})
                if args.apply:
                    mdx.write_text(txt)
            continue
        try:
            t = json.loads(tracks.read_text())
            m = json.loads(meta.read_text()) if meta.exists() else {}
        except Exception:
            skipped.append({"album": d.name, "reason": "unreadable tracks/meta"})
            continue
        if not isinstance(t.get("tracks"), list):
            continue

        txt = mdx.read_text()
        original = txt

        rej = {}
        if rejected.exists():
            try:
                rej = json.loads(rejected.read_text())
            except Exception:
                pass

        track_count = len(t["tracks"])
        edges = 0
        if rel.exists():
            try:
                edges = len(json.loads(rel.read_text()).get("tracks") or [])
            except Exception:
                pass

        # Kontaminace je prokázaná, jen když MDX hodnota odpovídá odmítnutému
        # importu. Jiné rozpory patří do redakční fronty, ne k automatické opravě.
        rej_count = rej.get("total_tracks") if isinstance(rej.get("total_tracks"), int) else None
        rej_dur_min = None
        if isinstance(rej.get("total_duration_sec"), int) and rej.get("total_duration_sec") > 0:
            rej_dur_min = int(rej["total_duration_sec"] // 60)

        dur_sec = t.get("total_duration_sec") or m.get("durationSec") or 0
        acc_upc = str(t.get("upc") or m.get("upc") or "").strip()
        acc_cover = str(t.get("cover_xl") or "").strip()
        rej_upc = str(rej.get("upc") or "").strip()
        rej_cover = str(rej.get("cover_xl") or "").strip()

        edits = []

        # UPC — jen prokázaná kontaminace z odmítnutého importu.
        if len(rej_upc) >= 8 and rej_upc in txt:
            if len(acc_upc) >= 8 and acc_upc.isdigit():
                txt = txt.replace(rej_upc, acc_upc)
                edits.append(f"upc {rej_upc}→{acc_upc}")
            else:
                txt = re.sub(rf"\s*·\s*\*\*UPC:\*\*\s*{rej_upc}", "", txt)
                edits.append("upc rejected removed")

        # Počet skladeb — jen když MDX nese číslo odmítnutého importu.
        # Nahradit smíme jen při plné shodě všech strukturovaných zdrojů;
        # jinak sporné číslo radši skryjeme.
        if rej_count is not None:
            match = COUNT_RE.search(txt)
            if match and int(match.group(1)) == rej_count and rej_count != track_count:
                full_agreement = (
                    m.get("trackCount") == track_count
                    and t.get("total_tracks") == track_count
                    and edges == track_count
                )
                if full_agreement:
                    txt = COUNT_RE.sub(f"**Počet skladeb:** {track_count}", txt, count=1)
                    edits.append(f"count {rej_count}→{track_count}")
                else:
                    txt = COUNT_RE.sub("", txt, count=1)
                    txt = txt.replace(" ·  ", " · ").replace("  · ", " · ")
                    edits.append("count disputed removed")

        # Délka — opět jen prokázaná kontaminace; chybějící zdroj maže údaj.
        match = DUR_RE.search(txt)
        if dur_sec and dur_sec > 0:
            expected = minutes(dur_sec)
            if match and rej_dur_min is not None and int(match.group(1)) == rej_dur_min and int(match.group(1)) != expected:
                txt = DUR_RE.sub(f"**Délka:** {expected} min", txt, count=1)
                edits.append(f"dur {match.group(1)}→{expected}")
        elif match:
            txt = DUR_RE.sub("", txt, count=1)
            txt = txt.replace(" ·  ", " · ").replace("  · ", " · ")
            edits.append("dur unverifiable removed")

        # Cover z odmítnutého importu
        if rej_cover and rej_cover in txt:
            if acc_cover:
                txt = txt.replace(rej_cover, acc_cover)
                edits.append("cover rejected→accepted")
            else:
                txt = COVER_RE.sub("", txt, count=1)
                txt = txt.replace(" ·  ", " · ")
                edits.append("cover rejected removed")

        if txt != original:
            changes.append({"album": d.name, "edits": edits})
            if args.apply:
                mdx.write_text(txt)
        else:
            # vypsat jen relevantní neřešené stavy
            pass

    changes.sort(key=lambda x: x["album"])
    summary = {"mode": "apply" if args.apply else "dry-run", "albums": len(changes), "changes": changes}
    REPORT.parent.mkdir(exist_ok=True)
    REPORT.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"mode": summary["mode"], "albums": len(changes)}, ensure_ascii=False))
    for c in changes:
        print(c["album"], "; ".join(c["edits"]))
    if not args.apply:
        print("DRY-RUN — pro zápis použij --apply")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
