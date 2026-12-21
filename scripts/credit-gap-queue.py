#!/usr/bin/env python3
"""Kreditní fronta: alba s největší mezerou v producentských kreditech.

Deterministický report pro redakci / Discogs import:
  - počet skladeb alba, kolik má doloženou produkci, mezera;
  - řazení podle mezery (top 100);
  - příznak discogsReleaseId (připraveno pro import po dodání tokenu).

Výstup: reports/credit-gap-queue.md + .json
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".content-cache" / "entities.json"
OUT_MD = ROOT / "reports" / "credit-gap-queue.md"
OUT_JSON = ROOT / "reports" / "credit-gap-queue.json"


def main() -> None:
    cache = json.loads(CACHE.read_text())
    rows = []
    for album in cache.values():
        if album.get("type") != "album":
            continue
        track_ids = (album.get("outbound") or {}).get("HAS_TRACK") or []
        tracks = [cache[t] for t in track_ids if t in cache and cache[t].get("type") == "track"]
        if not tracks:
            continue
        with_prod = sum(1 for t in tracks if (t.get("outbound") or {}).get("PRODUCED_BY"))
        extra = album.get("extraMeta") or {}
        rows.append({
            "album": album["id"],
            "title": album.get("title"),
            "url": f"/alba/{album.get('slug')}",
            "tracks": len(tracks),
            "with_production": with_prod,
            "gap": len(tracks) - with_prod,
            "year": extra.get("year") or (album.get("publishedAt") or "")[:4],
            "label": extra.get("label") or "",
            "discogs_release_id": extra.get("discogsReleaseId") or "",
        })

    rows.sort(key=lambda r: (-r["gap"], r["title"] or ""))
    total_tracks = sum(r["tracks"] for r in rows)
    total_with = sum(r["with_production"] for r in rows)
    albums_zero = sum(1 for r in rows if r["with_production"] == 0)
    albums_full = sum(1 for r in rows if r["gap"] == 0)

    md = [
        "# Kreditní fronta — produkce chybí",
        "",
        "_Generováno `scripts/credit-gap-queue.py`. Kandidáti pro Discogs/booklet import; nic se nedoplňuje automaticky._",
        "",
        "| Metrika | Hodnota |",
        "|---|---:|",
        f"| Alb celkem | {len(rows)} |",
        f"| Alb s nulovou produkcí | {albums_zero} |",
        f"| Alb s plnou produkcí | {albums_full} |",
        f"| Skladeb celkem | {total_tracks} |",
        f"| Skladby s doloženou produkcí | {total_with} ({total_with * 100 / total_tracks:.1f} %) |",
        "",
        "## Top 100 podle mezery",
        "",
        "| Album | Skladby | Produkce | Mezera | Rok | Label | Discogs ID |",
        "|---|---:|---:|---:|---|---|---|",
    ]
    for r in rows[:100]:
        md.append(
            f"| [{r['title']}]({r['url']}) | {r['tracks']} | {r['with_production']} | {r['gap']} | {r['year'] or ''} | {r['label']} | {r['discogs_release_id']} |"
        )
    OUT_MD.write_text("\n".join(md) + "\n")
    OUT_JSON.write_text(json.dumps({
        "albums": len(rows), "albums_zero_production": albums_zero, "albums_full_production": albums_full,
        "tracks": total_tracks, "tracks_with_production": total_with,
        "rows": rows,
    }, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({
        "albums": len(rows), "zero": albums_zero, "full": albums_full,
        "tracks": total_tracks, "with_production": total_with,
        "pct": round(total_with * 100 / total_tracks, 2),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
