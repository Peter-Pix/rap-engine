#!/usr/bin/env python3
"""
V1 — Whisper fallback pro rozhovory bez auto-titulků.

Pro interview entity BEZ transcript.json: stáhne audio (yt-dlp), přepíše
whisper-cli (ggml-small), parsuje SRT → transcript.json.

Idempotentní — skáče entity, které už transcript.json mají.

Použití:
  python3 scripts/ingest-transcripts-whisper.py --limit N   # prvních N
  python3 scripts/ingest-transcripts-whisper.py --write     # (implicitní, zapisuje)
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
MODEL = str(Path.home() / ".cache" / "whisper.cpp" / "ggml-small.bin")
LIMIT = None
if "--limit" in sys.argv:
    LIMIT = int(sys.argv[sys.argv.index("--limit") + 1])


def ts_to_s(h, m, s, ms="0"):
    return int(h) * 3600 + int(m) * 60 + float(f"{s}.{ms}")


def parse_srt(text):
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


def run(cmd, timeout=600):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except Exception as e:
        return None


def main():
    dirs = sorted(
        d for d in ENT.iterdir() if d.name.startswith("interview_") and not (d / "transcript.json").exists()
    )
    if LIMIT:
        dirs = dirs[:LIMIT]

    print(f"Zpracovávám {len(dirs)} rozhovorů Whisperem (model small)...\n")

    for i, d in enumerate(dirs):
        meta = json.loads((d / "meta.json").read_text())
        vid = meta.get("youtubeId")
        title = meta.get("title", d.name)[:50]
        if not vid:
            print(f"  ⚠️ {title} — bez youtubeId")
            continue

        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "audio"
            url = f"https://www.youtube.com/watch?v={vid}"

            # 1) audio
            r = run(["yt-dlp", "-x", "--audio-format", "mp3", "--audio-quality", "0",
                     "-o", str(base), "--no-warnings", "--no-progress", "--no-update", url], timeout=300)
            mp3 = Path(str(base) + ".mp3")
            if not mp3.exists():
                print(f"  ✗ {title} — audio fail")
                continue

            # 2) transkripce
            r = run(["whisper-cli", "-m", MODEL, "-l", "cs", "-t", "8",
                     "-osrt", "-of", str(base), str(mp3)], timeout=1800)
            srt = Path(str(base) + ".srt")
            if not srt.exists():
                print(f"  ✗ {title} — whisper fail")
                continue

            segs = parse_srt(srt.read_text(encoding="utf-8", errors="ignore"))
            if not segs:
                print(f"  ✗ {title} — prázdný přepis")
                continue

            (d / "transcript.json").write_text(
                json.dumps({"segments": segs}, ensure_ascii=False, indent=1) + "\n"
            )
            words = sum(len(s["text"].split()) for s in segs)
            print(f"  ✓ [{i+1}/{len(dirs)}] {title} — {len(segs)} segmentů, {words} slov")

    print("\nHotovo.")


if __name__ == "__main__":
    main()
