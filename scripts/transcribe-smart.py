#!/usr/bin/env python3
"""
V1.5 — chytrý dvouprůchodový transkript (OpenRouter).

Průchod 1 (turbo): openai/whisper-large-v3-turbo (OpenRouter, $0.0002/min) →
    hrubý transkript + timestampy (verbose_json).
Importance detection: označí segmenty s entitami (fuzzy) + inside-info slovy,
vyřadí intro/outro.
Průchod 2 (refine): openai/gpt-4o-transcribe (OpenRouter, $0.006/min) jen na
    důležité spany.

Idempotentní — přeskočí, co už transcript.json má (pokud není --force).

Použití:
  python3 scripts/transcribe-smart.py --limit N
  python3 scripts/transcribe-smart.py --only-slug <slug>
  python3 scripts/transcribe-smart.py --force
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
KP = ROOT / ".env.local"
if KP.exists():
    for line in KP.read_text().splitlines():
        if line.startswith("OPENROUTER_API_KEY="):
            KEY = line.split("=", 1)[1].strip().strip('"').strip("'")
            break

OR_BASE = "https://openrouter.ai/api/v1/audio/transcriptions"
TURBO_MODEL = "openai/whisper-large-v3-turbo"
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


def openrouter_transcribe(audio_path: Path, model: str, verbose=False):
    if not KEY:
        return None
    boundary = uuid.uuid4().hex
    data = audio_path.read_bytes()
    pre = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{audio_path.name}\"\r\n"
        f"Content-Type: audio/mpeg\r\n\r\n"
    ).encode()
    fmt = "verbose_json" if verbose else "json"
    post = (
        f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\n{model}\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\ncs\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"response_format\"\r\n\r\n{fmt}\r\n"
        f"--{boundary}--\r\n"
    ).encode()
    body = pre + data + post
    req = urllib.request.Request(
        OR_BASE, data=body,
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


def get_duration(path: Path) -> float:
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(path)], timeout=30)
    try:
        return float(r.stdout.strip()) if r and r.stdout else 0.0
    except Exception:
        return 0.0


def transcribe_turbo_chunked(small: Path, chunk_sec=1400):
    """Turbo pass s rozsekáním dlouhého audia (whisper 400 na >~25MB / ~2h).
    Vrátí dict {"segments": [...]} jako openrouter_transcribe(verbose=True)."""
    dur = get_duration(small)
    if dur <= chunk_sec:
        return openrouter_transcribe(small, TURBO_MODEL, verbose=True)

    all_segs = []
    start = 0.0
    while start < dur:
        end = min(start + chunk_sec, dur)
        chunk = small.with_name(f"chunk_{int(start)}.mp3")
        run(["ffmpeg", "-y", "-i", str(small), "-ss", str(start), "-to", str(end),
             "-c", "copy", str(chunk)], timeout=60)
        if not chunk.exists():
            break
        resp = openrouter_transcribe(chunk, TURBO_MODEL, verbose=True)
        if resp and resp.get("segments"):
            for s in resp["segments"]:
                txt = (s.get("text") or "").strip()
                if txt:
                    all_segs.append({
                        "start": round(start + s["start"], 2),
                        "end": round(start + s["end"], 2),
                        "text": txt,
                    })
        start = end
    return {"segments": all_segs}


def main():
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_"))
    if "--force" not in sys.argv:
        dirs = [d for d in dirs if not (d / "transcript.json").exists()]
    if "--limit" in sys.argv:
        dirs = dirs[: int(sys.argv[sys.argv.index("--limit") + 1])]
    if "--only-slug" in sys.argv:
        slug = sys.argv[sys.argv.index("--only-slug") + 1]
        dirs = [d for d in dirs if slug in d.name]

    entity_names = load_entity_names()
    print(f"{len(entity_names)} entit, {len(dirs)} rozhovorů (OpenRouter turbo+gpt-4o)\n")

    for i, d in enumerate(dirs):
        meta = json.loads((d / "meta.json").read_text())
        vid = meta.get("youtubeId")
        title = meta.get("title", d.name)[:46]
        total_dur = meta.get("durationSeconds", 0)
        if not vid:
            continue

        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "a"
            # 1) audio (64k mp3) + 16k mono pro turbo pass
            r = run(["yt-dlp", "-x", "--audio-format", "mp3", "--audio-quality", "5",
                     "-o", str(base), "--no-warnings", "--no-progress", "--no-update",
                     "--cookies-from-browser", "chrome",
                     f"https://www.youtube.com/watch?v={vid}"], timeout=300)
            src = Path(str(base) + ".mp3")
            if not src.exists():
                print(f"  ✗ [{i+1}/{len(dirs)}] {title} — audio fail")
                continue
            small = Path(tmp) / "small.mp3"
            run(["ffmpeg", "-y", "-i", str(src), "-ar", "16000", "-ac", "1", "-b:a", "24k", str(small)], timeout=120)

            # 2) turbo pass (verbose_json → segmenty), s rozsekáním dlouhého audia
            resp = transcribe_turbo_chunked(small)
            if not resp or not resp.get("segments"):
                print(f"  ✗ [{i+1}/{len(dirs)}] {title} — turbo fail")
                continue
            segs = [{"start": round(s["start"], 2), "end": round(s["end"], 2), "text": s["text"].strip()}
                    for s in resp["segments"] if s.get("text", "").strip()]

            important = [s for s in segs if is_important(s["text"], entity_names, s["start"], total_dur)]
            print(f"  · [{i+1}/{len(dirs)}] {title} — {len(segs)} seg, {len(important)} důležitých ({len(important)/max(len(segs),1):.0%})")

            # 3) spany + refine (gpt-4o)
            spans = []
            for s in important:
                if spans and s["start"] - spans[-1][-1]["end"] < 4:
                    spans[-1].append(s)
                else:
                    spans.append([s])
            refined = 0
            for span in spans:
                wav = Path(tmp) / "clip.wav"
                start = max(0, span[0]["start"] - 1)
                end = span[-1]["end"] + 1
                run(["ffmpeg", "-y", "-i", str(src), "-ss", str(start), "-to", str(end),
                     "-ar", "16000", "-ac", "1", str(wav)], timeout=60)
                if not wav.exists():
                    continue
                txt = openrouter_transcribe(wav, REFINE_MODEL, verbose=False)
                if txt and txt.get("text"):
                    span[0]["text"] = txt["text"].strip()
                    span[0]["refined"] = True
                    span[0]["end"] = span[-1]["end"]
                    for s in span[1:]:
                        s["text"] = ""
                        s["merged"] = True
                    refined += 1

            (d / "transcript.json").write_text(
                json.dumps({"segments": segs, "refinedCount": refined}, ensure_ascii=False, indent=1) + "\n"
            )
            print(f"  ✓ [{i+1}/{len(dirs)}] {title} — {refined} spanů upřesněno gpt-4o")

    print("\nHotovo.")


if __name__ == "__main__":
    main()
