#!/usr/bin/env python3
"""
V1.5 — chytrý dvouprůchodový transkript.

Průchod 1 (zdarma): lokální whisper.cpp small → hrubý transkript + timestampy.
Importance detection: označí segmenty s entitami (fuzzy) + inside-info klíčovými
slovy, vyřadí intro/outro.
Průchod 2 (gpt-4o-transcribe): jen důležité segmenty se vytáhnou (ffmpeg slice)
a přepíšou nejkvalitnějším modelem.

Výstup: transcript.json {segments: [{start,end,text,refined?}], refinedCount}.

Použití:
  python3 scripts/transcribe-smart.py --limit N
  python3 scripts/transcribe-smart.py --only-slug <slug>
"""
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
MODEL = str(Path.home() / ".cache" / "whisper.cpp" / "ggml-small.bin")
OPENAI_KEY = None
KEYPATH = ROOT / ".env.local"
if KEYPATH.exists():
    for line in KEYPATH.read_text().splitlines():
        if line.startswith("OPENAI_API_KEY="):
            OPENAI_KEY = line.split("=", 1)[1].strip().strip('"').strip("'")
            break

REFINE_MODEL = "gpt-4o-transcribe"

# Inside-info klíčová slova (bez diakritiky, lowercase)
INFO_KEYWORDS = [
    "album", "track", "beat", "beaty", "feat", "feature", "spolu", "spoluprac",
    "nahral", "vydal", "deska", "desky", "ep", "singl", "mixtape", "label",
    "kontrakt", "smlouva", "karier", "rok", "let", "cislo", "prodej", "stream",
    "spotify", "deezer", "klip", "videoklip", "tour", "turu", "arena", "o2",
    "producent", "produkoval", "beatmaker", "studio", "nahr", "mastering",
    "mix", "text", "verze", "remix", "host", "hoste", "guest",
]

# Intro/outro signály (segmenty k vyřazení)
INTRO_OUTRO = [
    "dobry den", "vitam", "vitajte", "jmenuju", "dneska tady", "dnes je tady",
    "dnes tu", "predstavim", "predstavuji", "host dne", "vas povede",
    "dejte like", "dejte lajk", "lajk", "odebir", "odebírej", "sledujte",
    "sleduj", "odkaz", "popisku", "koment", "sdilej", "diky za", "dekuji za",
    "nasledujici dil", "pristi dil", "uvidime se", "naschledanou", "cau a",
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
    names = []
    for e in ent.values():
        t = e.get("title", "")
        if t:
            names.append((norm(t), t))
    return names


def parse_srt(text):
    segments = []
    for block in text.strip().split("\n\n"):
        lines = block.strip().split("\n")
        if len(lines) < 2:
            continue
        m = re.match(r"(\d{2}):(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[.,](\d{3})", lines[1])
        if not m:
            continue
        g = m.groups()
        start = int(g[0]) * 3600 + int(g[1]) * 60 + float(f"{g[2]}.{g[3]}")
        end = int(g[4]) * 3600 + int(g[5]) * 60 + float(f"{g[6]}.{g[7]}")
        txt = " ".join(lines[2:]).strip()
        if txt:
            segments.append({"start": round(start, 2), "end": round(end, 2), "text": txt})
    return segments


def is_important(text, entity_names, start, total_dur):
    t = norm(text)
    if not t:
        return False
    # intro/outro (první/last ~90 s nebo signální slova)
    if start < 90 or (total_dur > 0 and start > total_dur - 90):
        return False
    for kw in INTRO_OUTRO:
        if kw in t:
            return False
    score = 0
    for kw in INFO_KEYWORDS:
        if kw in t:
            score += 2
    # entity fuzzy (přesná i částečná shoda norm jména)
    for nname, _ in entity_names:
        if len(nname) < 4:
            continue
        if nname in t:
            score += 5
            break
    return score >= 3


def whisper_transcribe(mp3, base):
    r = run(["whisper-cli", "-m", MODEL, "-l", "cs", "-t", "8", "-osrt", "-of", str(base), str(mp3)], timeout=1800)
    srt = Path(str(base) + ".srt")
    if not srt.exists():
        return None
    return parse_srt(srt.read_text(encoding="utf-8", errors="ignore"))


def openai_refine(wav_path):
    if not OPENAI_KEY:
        return None
    import urllib.request
    import uuid
    boundary = uuid.uuid4().hex
    data = wav_path.read_bytes()
    pre = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"clip.wav\"\r\n"
        f"Content-Type: audio/wav\r\n\r\n"
    ).encode()
    post = (
        f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\n{REFINE_MODEL}\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\ncs\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"response_format\"\r\n\r\ntext\r\n"
        f"--{boundary}--\r\n"
    ).encode()
    body = pre + data + post
    req = urllib.request.Request(
        "https://api.openai.com/v1/audio/transcriptions",
        data=body,
        headers={
            "Authorization": f"Bearer {OPENAI_KEY}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return r.read().decode("utf-8", errors="ignore").strip()
    except Exception as e:
        print(f"    ⚠️ OpenAI chyba: {e}")
        return None


def main():
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_"))
    # idempotentní — přeskoč už zpracované (pokud není --force)
    if "--force" not in sys.argv:
        dirs = [d for d in dirs if not (d / "transcript.json").exists()]
    if "--limit" in sys.argv:
        dirs = dirs[: int(sys.argv[sys.argv.index("--limit") + 1])]
    if "--only-slug" in sys.argv:
        slug = sys.argv[sys.argv.index("--only-slug") + 1]
        dirs = [d for d in dirs if slug in d.name]

    entity_names = load_entity_names()
    print(f"{len(entity_names)} entit pro matching, {len(dirs)} rozhovorů\n")

    for i, d in enumerate(dirs):
        meta = json.loads((d / "meta.json").read_text())
        vid = meta.get("youtubeId")
        title = meta.get("title", d.name)[:46]
        total_dur = meta.get("durationSeconds", 0)
        if not vid:
            continue

        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "audio"
            r = run(["yt-dlp", "-x", "--audio-format", "mp3", "--audio-quality", "5",
                     "-o", str(base), "--no-warnings", "--no-progress", "--no-update",
                     f"https://www.youtube.com/watch?v={vid}"], timeout=300)
            mp3 = Path(str(base) + ".mp3")
            if not mp3.exists():
                print(f"  ✗ [{i+1}/{len(dirs)}] {title} — audio fail")
                continue

            # Průchod 1: lokální whisper
            segs = whisper_transcribe(mp3, base)
            if not segs:
                print(f"  ✗ [{i+1}/{len(dirs)}] {title} — whisper fail")
                continue

            # Importance detection
            important = [s for s in segs if is_important(s["text"], entity_names, s["start"], total_dur)]
            imp_ratio = len(important) / max(len(segs), 1)
            print(f"  · [{i+1}/{len(dirs)}] {title} — {len(segs)} seg, {len(important)} důležitých ({imp_ratio:.0%})")

            # Sloučení sousedních důležitých segmentů do spanů (méně volání + lepší kontext)
            spans = []
            for s in important:
                if spans and s["start"] - spans[-1][-1]["end"] < 4:
                    spans[-1].append(s)
                else:
                    spans.append([s])

            # Průchod 2: gpt-4o na každý span
            refined = 0
            for span in spans:
                wav = Path(tmp) / "clip.wav"
                start = max(0, span[0]["start"] - 1)
                end = span[-1]["end"] + 1
                r = run(["ffmpeg", "-y", "-i", str(mp3), "-ss", str(start),
                         "-to", str(end), "-ar", "16000", "-ac", "1", str(wav)], timeout=60)
                if not wav.exists():
                    continue
                txt = openai_refine(wav)
                if txt:
                    span[0]["text"] = txt
                    span[0]["refined"] = True
                    span[0]["end"] = span[-1]["end"]
                    for s in span[1:]:
                        s["text"] = ""
                        s["merged"] = True
                    refined += 1

            out = {"segments": segs, "refinedCount": refined}
            (d / "transcript.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
            print(f"  ✓ [{i+1}/{len(dirs)}] {title} — {refined} spanů upřesněno gpt-4o")

    print("\nHotovo.")


if __name__ == "__main__":
    main()
