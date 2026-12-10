#!/usr/bin/env python3
"""
Backfill metadat o zpracování transkriptů (_meta v transcript.json).

Zapíše, jakým modelem/fází transkript vznikl, abychom věděli kvalitu jednotlivých
částí a mohli je cíleně přerenderovat (bez nové transkripce všeho).

Dry-run defaultně.

Použití:
  python3 scripts/backfill-transcript-meta.py --dry-run
  python3 scripts/backfill-transcript-meta.py --write
"""
import datetime
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
WRITE = "--write" in sys.argv


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def main():
    count = 0
    for d in sorted(ENT.iterdir()):
        if not d.name.startswith("interview_"):
            continue
        t = d / "transcript.json"
        if not t.exists():
            continue
        data = json.loads(t.read_text())
        if "_meta" in data:
            continue  # už má metadata
        m = {
            "pipeline": "transcribe-smart",
            "asrModel": "openai/whisper-large-v3-turbo",
            "refineModel": "openai/gpt-4o-transcribe",
            "diarization": "assemblyai" if (d / "diarization.json").exists() else None,
            "corrections": [],
            "version": 0,
            "createdAt": now(),
        }
        data["_meta"] = m
        count += 1
        if WRITE:
            t.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        else:
            print(f"  🔎 {d.name}")
    print(f"\n{count} transkriptů bez metadat" + (" (zapsáno)" if WRITE else " (dry-run)"))


if __name__ == "__main__":
    main()
