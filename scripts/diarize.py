#!/usr/bin/env python3
"""
Diarizace přes AssemblyAI (hostovaná, žádný lokální model).

Vrátí utterances s labelem mluvčího (A/B) + časy + jazyk detekovaný.

Použití:
  python3 scripts/diarize.py <audio.wav|mp3>
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

KEY = None
for line in (Path(".env.local").read_text().splitlines()):
    if line.startswith("ASSEMBLYAI_API_KEY="):
        KEY = line.split("=", 1)[1].strip().strip('"').strip("'")
        break

UPLOAD = "https://api.assemblyai.com/v2/upload"
TRANSCRIPT = "https://api.assemblyai.com/v2/transcript"


def upload(path):
    data = Path(path).read_bytes()
    req = urllib.request.Request(UPLOAD, data=data, headers={"Authorization": KEY, "Content-Type": "application/octet-stream"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())["upload_url"]


def diarize(url):
    body = json.dumps({"audio_url": url, "speaker_labels": True, "language_detection": True}).encode()
    req = urllib.request.Request(TRANSCRIPT, data=body, headers={"Authorization": KEY, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        tid = json.loads(r.read())["id"]
    for _ in range(90):
        time.sleep(3)
        req = urllib.request.Request(f"{TRANSCRIPT}/{tid}", headers={"Authorization": KEY})
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.loads(r.read())
        if d["status"] in ("completed", "error"):
            return d
    return d


def main():
    path = sys.argv[1]
    url = upload(path)
    d = diarize(url)
    if d.get("status") != "completed":
        print("chyba:", d.get("status"), d.get("error"))
        return
    print(f"lang: {d.get('language_code')} | dur: {d.get('audio_duration')}s | confidence: {d.get('confidence')}")
    for u in d.get("utterances", []):
        spk = u["speaker"]
        txt = u["text"]
        t0 = u["start"] / 1000
        print(f"  [{t0:6.1f}s] {spk}: {txt}")


if __name__ == "__main__":
    main()
