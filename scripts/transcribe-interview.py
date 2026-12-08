#!/usr/bin/env python3
"""Fáze 3.2 — Interview → transkript přes lokální whisper.cpp (bez ban risku).

STRATEGIE (lekce z banu 16.10.2026):
  - YouTube blokuje auto-titulky (429/403), ale AUDIO jde stáhnout.
  - yt-dlp (impersonation) stáhne audio → ffmpeg WAV → whisper-cli přepíše.
  - ŽÁDNÝ scraping titulků → žádný 429, žádný ban.

Pipeline:
  1. yt-dlp stáhne audio (bestaudio → mp3, impersonation Chrome-136)
  2. ffmpeg → WAV 16kHz mono
  3. whisper-cli (whisper.cpp, base model) přepíše
  4. extrahuje signály (claimy) z přepisu

Použití:
  python3 scripts/transcribe-interview.py [--artist "Ektor"] [--vid VIDEO_ID]
"""
import json, os, subprocess, sys, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, ".data", "interview-transcripts.json")
TMP = os.path.join(ROOT, ".tmp", "yt-audio")
VENV = os.path.join(ROOT, ".venv", "bin", "python")
WHISPER_MODEL = os.path.join(ROOT, ".tmp", "whisper-models", "ggml-small.bin")
# fallback: base model (rychlejší, horší CZ) — použít při nedostatku RAM/času
WHISPER_MODEL_BASE = os.path.join(ROOT, ".tmp", "whisper-models", "ggml-base.bin")
LANG = "cs"

KNOWN = {
    "Ektor": ["VJHoL83kFms", "eYnL00iZy5I"],
    "Hard Rico": ["V3haWN5zn28"],
    "Smack One": ["4k3cZ2rTZcc"],
    "PTK": ["uGb8EhXgzpM"],
    "Rytmus": ["yNrmCuo3Lm0"],
}

def download_audio(vid):
    os.makedirs(TMP, exist_ok=True)
    mp3 = os.path.join(TMP, f"{vid}.mp3")
    if os.path.exists(mp3) and os.path.getsize(mp3) > 1000:
        return mp3
    cmd = [VENV, "-m", "yt_dlp", "-f", "bestaudio", "--extract-audio",
           "--audio-format", "mp3", "--audio-quality", "5",
           "--impersonate", "Chrome-136", "--no-warnings",
           "--sleep-requests", "2", "-o", mp3, f"https://www.youtube.com/watch?v={vid}"]
    subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    if os.path.exists(mp3) and os.path.getsize(mp3) > 1000:
        return mp3
    return None

def to_wav(mp3):
    wav = mp3.replace(".mp3", ".wav")
    if os.path.exists(wav) and os.path.getsize(wav) > 1000:
        return wav
    cmd = ["ffmpeg", "-y", "-i", mp3, "-ar", "16000", "-ac", "1",
           "-c:a", "pcm_s16le", wav]
    subprocess.run(cmd, capture_output=True, timeout=120)
    return wav if os.path.exists(wav) else None

def transcribe(wav):
    txt = wav.replace(".wav", ".txt")
    cmd = ["whisper-cli", "-m", WHISPER_MODEL, "-f", wav, "-l", LANG,
           "-otxt", "-of", txt.replace(".txt", "")]
    subprocess.run(cmd, capture_output=True, timeout=900)
    if os.path.exists(txt):
        return open(txt, encoding="utf-8").read()
    return None

YEAR_RE = re.compile(r"\b(19\d\d|20\d\d)\b")

def extract_signals(text):
    signals = []
    seen = set()
    low = unicodedata.normalize("NFKD", text or "").lower()
    marks = []
    for m in YEAR_RE.finditer(text or ""):
        marks.append(m.start())
    for kw in ["feat", "feature", "host", "album", "deska", "desku", "track",
               "singl", "platina", "O2", "arena", "detektor"]:
        for m in re.finditer(kw, low):
            marks.append(m.start())
    marks = sorted(set(marks))
    for i in marks:
        lo = max(0, i - 150); hi = min(len(text), i + 200)
        win = text[lo:hi].strip()
        key = lo // 100
        if key in seen:
            continue
        seen.add(key)
        if len(win) < 30:
            continue
        signals.append(win)
    return signals

def main():
    only = sys.argv[sys.argv.index("--artist") + 1] if "--artist" in sys.argv else None
    vid_arg = sys.argv[sys.argv.index("--vid") + 1] if "--vid" in sys.argv else None

    res = {}
    if os.path.exists(OUT):
        res = json.load(open(OUT, encoding="utf-8"))

    if vid_arg:
        target = {"manual": [vid_arg]}
    elif only and only in KNOWN:
        target = {only: KNOWN[only]}
    else:
        target = KNOWN

    for name, vids in target.items():
        print(f"\n=== {name} ===", flush=True)
        res[name] = {"videos": []}
        for vid in vids[:3]:
            print(f"  stahuji audio {vid}...", flush=True)
            mp3 = download_audio(vid)
            if not mp3:
                res[name]["videos"].append({"id": vid, "error": "audio download failed"})
                continue
            print(f"    převádím na WAV...", flush=True)
            wav = to_wav(mp3)
            if not wav:
                res[name]["videos"].append({"id": vid, "error": "wav convert failed"})
                continue
            print(f"    přepisuji (whisper.cpp)...", flush=True)
            text = transcribe(wav)
            if text:
                sig = extract_signals(text)
                res[name]["videos"].append({
                    "id": vid, "transcript": text,
                    "signals": sig, "n_signals": len(sig),
                })
                print(f"    OK: {len(text)} znaků, {len(sig)} signálů", flush=True)
            else:
                res[name]["videos"].append({"id": vid, "error": "transcribe failed"})
                print(f"    ERR: transcribe", flush=True)

        json.dump(res, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    print(f"\nDONE → {OUT}")

if __name__ == "__main__":
    main()
