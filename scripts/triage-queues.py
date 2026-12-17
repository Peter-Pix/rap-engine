#!/usr/bin/env python3
"""Přetřídí nálezy preflightu do redakčních front (neblokující report).

Fronty:
  1. Edice — album, kde MDX počet skladeb nesouhlasí se strukturovanými daty
     (reedice vs. bonusy vs. chyba — rozhodne člověk se zdrojem).
  2. Sdílené externí ID — deezerId/upc/isrc na více entitách
     (duplicita vs. legitimní více edic).
  3. Claimy bez doloženého mluvčího — legacy 638 claimů k revizi poslechem.

Výstup: reports/review-queues.md (přepíše).
"""
from __future__ import annotations

import collections
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
OUT = ROOT / "reports" / "review-queues.md"

MDX_COUNT_RE = re.compile(r"(?:počet skladeb\s*:\s*|obsahuje\s+(?:celkem\s+)?|celkem\s+)(\d+)\b", re.I)
TYPE_ROUTE = {
    "album": "alba", "track": "skladby", "artist": "raperi", "claim": "tvrzeni",
    "label": "labely", "genre": "zanry", "location": "lokality",
}


def norm_title(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", value.lower())


def main() -> None:
    cache = json.loads(CACHE.read_text())

    # ── Fronta 1: edice ────────────────────────────────────────────────
    editions: list[dict] = []
    for entity_id, album in cache.items():
        if album.get("type") != "album":
            continue
        d = ENT / entity_id
        tracks_path = d / "tracks.json"
        relations_path = d / "relations.json"
        mdx_path = d / "entity.mdx"
        if not mdx_path.exists():
            continue
        mdx = mdx_path.read_text()
        declared = [int(x) for x in MDX_COUNT_RE.findall(mdx.replace("*", ""))]
        if not declared:
            continue
        structured: dict[str, int] = {}
        if tracks_path.exists():
            try:
                t = json.loads(tracks_path.read_text())
                if isinstance(t.get("tracks"), list):
                    structured["tracklist"] = len(t["tracks"])
            except Exception:
                pass
        if relations_path.exists():
            try:
                r = json.loads(relations_path.read_text())
                if isinstance(r.get("tracks"), list) and r["tracks"]:
                    structured["edges"] = len(r["tracks"])
            except Exception:
                pass
        if album.get("extraMeta", {}).get("trackCount"):
            structured["meta.trackCount"] = album["extraMeta"]["trackCount"]
        if not structured:
            continue
        if len(set(structured.values())) != 1:
            continue  # strukturované zdroje se neshodnou → konflikt, ne MDX chyba
        structured_count = next(iter(structured.values()))
        for i, value in enumerate(declared):
            if value != structured_count:
                editions.append({
                    "album": entity_id,
                    "url": f"/alba/{album.get('slug')}",
                    "mdx": value,
                    "structured": structured_count,
                })
                break

    # ── Fronta 2: sdílená externí ID ────────────────────────────────────
    id_map: dict[tuple[str, str], list[str]] = collections.defaultdict(list)
    for entity_id, e in cache.items():
        if e.get("type") not in ("album", "track"):
            continue
        extra = e.get("extraMeta") or {}
        for field in ("deezerId", "upc", "isrc"):
            value = e.get(field) or extra.get(field)
            if value:
                id_map[(field, str(value).strip().upper())].append(entity_id)

    shared: list[dict] = []
    for (field, value), entities in sorted(id_map.items()):
        if len(entities) < 2:
            continue
        rows = []
        for entity_id in sorted(set(entities)):
            e = cache[entity_id]
            route = TYPE_ROUTE.get(e.get("type"), e.get("type"))
            rows.append({
                "id": entity_id,
                "url": f"/{route}/{e.get('slug')}",
                "title": e.get("title"),
                "type": e.get("type"),
            })
        shared.append({"field": field, "value": value, "entities": rows})

    # ── Fronta 3: claimy bez doloženého mluvčího ─────────────────────────
    claims = [
        (entity_id, e)
        for entity_id, e in cache.items()
        if e.get("type") == "claim" and (e.get("extraMeta") or {}).get("status") == "approved"
        and not (e.get("extraMeta") or {}).get("speakerEvidence")
    ]

    # ── Report ───────────────────────────────────────────────────────────
    lines = [
        "# Redakční fronty 4rap.cz",
        "",
        "_Generováno `scripts/triage-queues.py` — kandidáti k lidské revizi, ne automatické chyby._",
        "",
        "Širší seznam rozporů alb (kde se liší i strukturované zdroje mezi sebou) je v `reports/album-consistency.json` (`npm run audit:albums`).",
        "",
        "| Fronta | Počet |",
        "|---|---:|",
        f"| Edice (počet skladeb v MDX vs. data) | {len(editions)} |",
        f"| Sdílená externí ID | {len(shared)} |",
        f"| Claimy bez doloženého mluvčího | {len(claims)} |",
        "",
        "## 1 · Edice — rozpor MDX vs. strukturovaná data",
        "",
    ]
    if editions:
        lines.append("| Album | MDX | Strukturováno |")
        lines.append("|---|---:|---:|")
        for row in editions:
            lines.append(f"| [{row['album']}]({row['url']}) | {row['mdx']} | {row['structured']} |")
    else:
        lines.append("_žádné_")
    lines += ["", "## 2 · Sdílená externí ID (duplicita vs. reedice)", ""]
    if shared:
        for group in shared:
            lines.append(f"### {group['field']} `{group['value']}`")
            for row in group["entities"]:
                lines.append(f"- [{row['title']}]({row['url']}) `{row['id']}`")
            lines.append("")
    else:
        lines.append("_žádné_")
    lines += ["## 3 · Claimy bez doloženého mluvčího (revize poslechem)", ""]
    if claims:
        for entity_id, e in claims[:20]:
            route = TYPE_ROUTE["claim"]
            lines.append(f"- [{e.get('title')}](/{route}/{e.get('slug')}) `{entity_id}`")
        if len(claims) > 20:
            lines.append(f"…a dalších {len(claims) - 20}")
    else:
        lines.append("_žádné_")

    OUT.write_text("\n".join(lines) + "\n")
    print(json.dumps({"editions": len(editions), "shared_ids": len(shared), "claims": len(claims)}, ensure_ascii=False))
    print(f"→ {OUT}")


if __name__ == "__main__":
    main()
