#!/usr/bin/env python3
"""
V2 — detekce zmínek entit v transkriptech rozhovorů.

Pro každý segment fuzzy-matchuje názvy entit (normalizovaný substring, délka ≥ 4).
Výstup:
- relations.json:  "mentions": [entity_id, ...]   (graph edge MENTIONS)
- mentions.json:    {mentions: [{id, firstTs, count}]}  (pro rendering + deep-link)

Idempotentní (přepíše mentions znovu).

Použití:
  python3 scripts/detect-mentions.py            # dry-run
  python3 scripts/detect-mentions.py --write
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache"
WRITE = "--write" in sys.argv


def norm(s):
    return unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()


def load_entities():
    ent = json.loads((CACHE / "entities.json").read_text())
    # jen lidé (artist/producer/collective) — alba/tracky mají běžná slova jako název ("Jsem", "Spolu") → noise
    out = []
    for e in ent.values():
        if e.get("type") not in ("artist", "producer", "collective"):
            continue
        t = e.get("title", "")
        if not t:
            continue
        nt = norm(t)
        if len(nt) < 4:
            continue
        out.append((nt, e["id"], t))
    return out


def mentions_in_segment(segtext, entities):
    t = norm(segtext)
    if not t:
        return []
    hits = []
    for nt, eid, title in entities:
        if len(nt) >= 5:
            # víceslovné jména → substring; jednoslovné → word-boundary
            if " " in nt:
                if nt in t:
                    hits.append((eid, title))
            elif re.search(r"(?<![a-z0-9])" + re.escape(nt) + r"(?![a-z0-9])", t):
                hits.append((eid, title))
        else:  # 4 znaky → word-boundary
            if re.search(r"(?<![a-z0-9])" + re.escape(nt) + r"(?![a-z0-9])", t):
                hits.append((eid, title))
    return hits


def main():
    entities = load_entities()
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_") and (d / "transcript.json").exists())

    total_mentions = 0
    for d in dirs:
        data = json.loads((d / "transcript.json").read_text())
        segs = data.get("segments", [])
        agg = {}
        for s in segs:
            for eid, title in mentions_in_segment(s.get("text", ""), entities):
                if eid not in agg:
                    agg[eid] = {"firstTs": s["start"], "count": 0}
                agg[eid]["count"] += 1

        # vyřaď triviální jednoslovné zásahy s count==1? ne — necháme, ať review vidí vše
        mentions = [{"id": eid, "firstTs": v["firstTs"], "count": v["count"]} for eid, v in agg.items()]
        mentions.sort(key=lambda m: -m["count"])
        total_mentions += len(mentions)

        print(f"  {'✍️' if WRITE else '👀'} {d.name[10:48]} — {len(mentions)} zmínek")
        if WRITE:
            # mentions.json
            (d / "mentions.json").write_text(
                json.dumps({"mentions": mentions}, ensure_ascii=False, indent=1) + "\n"
            )
            # relations.json — doplň "mentions"
            rp = d / "relations.json"
            rel = json.loads(rp.read_text()) if rp.exists() else {}
            rel["mentions"] = [m["id"] for m in mentions]
            rp.write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")

    print(f"\n{'Zapsáno' if WRITE else 'Dry-run'}: {total_mentions} zmínek celkem.")


if __name__ == "__main__":
    main()
