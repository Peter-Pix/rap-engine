#!/usr/bin/env python3
"""
V1 — transkripty rozhovorů.

Fetch auto-titulky (YouTube auto-captions) přes yt-dlp, parsuje VTT → transcript.json
({segments: [{start, end, text}]}) do složky každé interview entity.

Bez transkriptu (žádné auto-captions) → vypíše jako chybějící (pro Whisper fallback).

Použití:
  python3 scripts/ingest-transcripts.py            # dry-run (vypíše pokrytí)
  python3 scripts/ingest-transcripts.py --write
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
WRITE = "--write" in sys.argv


def ts_to_s(h, m, s, ms="0"):
    return int(h) * 3600 + int(m) * 60 + float(f"{s}.{ms}")


def parse_srt(text: str):
    segments = []
    for block in text.strip().split("\n\n"):
        lines = block.strip().split("\n")
        if len(lines) < 2:
            continue
        m = re.match(
            r"(\d{2}):(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[.,](\d{3})",
            lines[1],
        )
        if not m:
            continue
        g = m.groups()
        start = ts_to_s(g[0], g[1], g[2], g[3])
        end = ts_to_s(g[4], g[5], g[6], g[7])
        txt = " ".join(lines[2:]).strip()
        if txt:
            segments.append({"start": round(start, 2), "end": round(end, 2), "text": txt})
    return segments


def fetch_srt(video_id: str, tmpdir: str) -> str | None:
    out = Path(tmpdir) / "out"
    cmd = [
        "yt-dlp", "--write-auto-subs", "--sub-langs", "cs-orig",
        "--skip-download", "--sub-format", "srt", "-o", str(out),
        "--no-warnings", "--no-progress", "--no-update",
        f"https://www.youtube.com/watch?v={video_id}",
    ]
    try:
        subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    except Exception:
        return None
    candidates = list(Path(tmpdir).glob("out*.srt"))
    if not candidates:
        return None
    return candidates[0].read_text(encoding="utf-8", errors="ignore")


def main():
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_"))
    found, missing = 0, 0
    for d in dirs:
        meta = json.loads((d / "meta.json").read_text())
        vid = meta.get("youtubeId")
        if not vid:
            missing += 1
            continue
        with tempfile.TemporaryDirectory() as tmp:
            srt = fetch_srt(vid, tmp)
        if not srt:
            print(f"  ✗ {meta['title'][:45]} — bez auto-titulků")
            missing += 1
            continue
        segs = parse_srt(srt)
        if not segs:
            print(f"  ✗ {meta['title'][:45]} — prázdný transkript")
            missing += 1
            continue
        words = sum(len(s["text"].split()) for s in segs)
        found += 1
        print(f"  ✓ {meta['title'][:45]} — {len(segs)} segmentů, {words} slov")
        if WRITE:
            (d / "transcript.json").write_text(
                json.dumps({"segments": segs}, ensure_ascii=False, indent=1) + "\n"
            )
    print(f"\n{'Zapsáno' if WRITE else 'Dry-run'}: {found} s transkriptem, {missing} bez (Whisper fallback).")


if __name__ == "__main__":
    main()
