#!/usr/bin/env python3
"""
Čistí transcript.json:
- odstraní prázdné/merged segmenty (span-merging artefakt smart pipeline)
- odstraní YouTube caption artefakty: ">>" prefix, [smích]/[potlesk]/[hudba]/[aplaus]
- přepočítá refinedCount

Idempotentní.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"

ARTIFACT_RE = re.compile(r"\[(smich|potlesk|hudba|aplaus|hudba hraje|vtip|smech|smeje se)\]", re.IGNORECASE)


def clean_text(t):
    t = re.sub(r"^\s*>>\s*", "", t)          # YouTube speaker marker
    t = ARTIFACT_RE.sub("", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    return t


def main():
    n = 0
    removed_segs = 0
    for d in ENT.iterdir():
        if not d.name.startswith("interview_"):
            continue
        tp = d / "transcript.json"
        if not tp.exists():
            continue
        data = json.loads(tp.read_text())
        segs = data.get("segments", [])
        out = []
        for s in segs:
            text = clean_text(s.get("text", ""))
            if not text:
                removed_segs += 1
                continue
            s["text"] = text
            out.append(s)
        data["segments"] = out
        data["refinedCount"] = sum(1 for s in out if s.get("refined"))
        tp.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
        n += 1
    print(f"Vyčištěno {n} transkriptů, odstraněno {removed_segs} prázdných/artefaktových segmentů.")


if __name__ == "__main__":
    main()
