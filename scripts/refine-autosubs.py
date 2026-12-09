#!/usr/bin/env python3
"""
V1.5b — gpt-4o refine na existující (auto-sub) transkripty, které ještě nemají
refined segmenty. Dovede jména/inside-info u auto-titulků na úroveň smart pipeline.

- přeskočí interview, které už mají refined segmenty (smart pipeline)
- přeskočí interview bez transcript.json (ty řeší transcribe-smart.py)
- importance detection → span merge → gpt-4o-transcribe (OpenRouter)

Použití:
  python3 scripts/refine-autosubs.py            # vše, co nemá refined
  python3 scripts/refine-autosubs.py --limit N
"""
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"

KEY = None
for line in (ROOT / ".env.local").read_text().splitlines():
    if line.startswith("OPENROUTER_API_KEY="):
        KEY = line.split("=", 1)[1].strip().strip('"').strip("'")
        break

OR_BASE = "https://openrouter.ai/api/v1/audio/transcriptions"
REFINE_MODEL = "openai/gpt-4o-transcribe"

INFO_KEYWORDS = [
    "album", "track", "beat", "beaty", "feat", "feature", "spolu", "spoluprac",
    "nahral", "vydal", "deska", "desky", "ep", "singl", "mixtape", "label",
    "kontrakt", "smlouva", "producent", "produkoval", "beatmaker", "studio",
    "nahr", "mastering", "remix", "host", "hoste",
]
INTRO_OUTRO = [
    "dobry den", "vitam", "vitajte", "jmenuju", "dneska tady", "dnes je tady",
    "dnes tu", "predstavim", "host dne", "vas povede", "dejte like", "dejte lajk",
    "lajk", "odebir", "sledujte", "sleduj", "odkaz", "popisku", "koment",
    "sdilej", "diky za", "dekuji za", "nasledujici dil", "pristi dil",
    "uvidime se", "naschledanou",
]


def norm(s):
    return unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()


def run(cmd, timeout=900):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except Exception:
        return None


def load_entity_names():
    ent = json.loads((ROOT / ".content-cache" / "entities.json").read_text())
    return [norm(e.get("title", "")) for e in ent.values() if e.get("title")]


def is_important(text, entity_names, start, total_dur):
    t = norm(text)
    if not t:
        return False
    if start < 90 or (total_dur > 0 and start > total_dur - 90):
        return False
    for kw in INTRO_OUTRO:
        if kw in t:
            return False
    score = 0
    for kw in INFO_KEYWORDS:
        if kw in t:
            score += 2
    for nname in entity_names:
        if len(nname) < 5:
            continue
        if nname in t:
            score += 5
            break
    return score >= 4


def openrouter_transcribe(audio_path: Path, model: str):
    if not KEY:
        return None
    boundary = uuid.uuid4().hex
    data = audio_path.read_bytes()
    pre = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{audio_path.name}\"\r\n"
        f"Content-Type: audio/mpeg\r\n\r\n"
    ).encode()
    post = (
        f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\n{model}\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\ncs\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"response_format\"\r\n\r\njson\r\n"
        f"--{boundary}--\r\n"
    ).encode()
    req = urllib.request.Request(
        OR_BASE, data=pre + data + post,
        headers={
            "Authorization": f"Bearer {KEY}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read().decode("utf-8", errors="ignore"))
    except Exception as e:
        print(f"    ⚠️ OpenRouter chyba: {e}")
        return None


def main():
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_") and (d / "transcript.json").exists())
    # jen ty bez refined segmentů
    pending = []
    for d in dirs:
        data = json.loads((d / "transcript.json").read_text())
        if not any(s.get("refined") for s in data.get("segments", [])):
            pending.append(d)
    dirs = pending
    if "--limit" in sys.argv:
        dirs = dirs[: int(sys.argv[sys.argv.index("--limit") + 1])]

    entity_names = load_entity_names()
    print(f"{len(entity_names)} entit, {len(dirs)} auto-sub transkriptů k refine (gpt-4o)\n")

    for i, d in enumerate(dirs):
        data = json.loads((d / "transcript.json").read_text())
        segs = data["segments"]
        meta = json.loads((d / "meta.json").read_text())
        vid = meta.get("youtubeId")
        title = meta.get("title", d.name)[:46]
        total_dur = meta.get("durationSeconds", 0)

        important = [s for s in segs if is_important(s["text"], entity_names, s["start"], total_dur)]
        print(f"  · [{i+1}/{len(dirs)}] {title} — {len(segs)} seg, {len(important)} důležitých ({len(important)/max(len(segs),1):.0%})")

        spans = []
        for s in important:
            if spans and s["start"] - spans[-1][-1]["end"] < 4:
                spans[-1].append(s)
            else:
                spans.append([s])

        refined = 0
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "a"
            r = run(["yt-dlp", "-x", "--audio-format", "mp3", "--audio-quality", "5",
                     "-o", str(base), "--no-warnings", "--no-progress", "--no-update",
                     "--cookies-from-browser", "chrome",
                     f"https://www.youtube.com/watch?v={vid}"], timeout=300)
            src = Path(str(base) + ".mp3")
            if not src.exists():
                print(f"  ✗ {title} — audio fail")
                continue

            # 1) extrahuj všechny wav (sériově, rychlé)
            span_wavs = []
            for si, span in enumerate(spans):
                wav = Path(tmp) / f"clip_{si}.wav"
                start = max(0, span[0]["start"] - 1)
                end = span[-1]["end"] + 1
                run(["ffmpeg", "-y", "-i", str(src), "-ss", str(start), "-to", str(end),
                     "-ar", "16000", "-ac", "1", str(wav)], timeout=60)
                if wav.exists():
                    span_wavs.append((span, wav))

            # 2) přepiš paralelně (gpt-4o je síťová latence — 8 workerů)
            from concurrent.futures import ThreadPoolExecutor
            def refine_one(sw):
                span, wav = sw
                return span, openrouter_transcribe(wav, REFINE_MODEL)
            with ThreadPoolExecutor(max_workers=8) as ex:
                results = list(ex.map(refine_one, span_wavs))

            for span, txt in results:
                if txt and txt.get("text"):
                    span[0]["text"] = txt["text"].strip()
                    span[0]["refined"] = True
                    span[0]["end"] = span[-1]["end"]
                    for s in span[1:]:
                        s["text"] = ""
                        s["merged"] = True
                    refined += 1

        data["segments"] = [s for s in segs if s["text"].strip()]
        data["refinedCount"] = refined
        (d / "transcript.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
        print(f"  ✓ [{i+1}/{len(dirs)}] {title} — {refined} spanů upřesněno gpt-4o")

    print("\nHotovo.")


if __name__ == "__main__":
    main()
