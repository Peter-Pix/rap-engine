#!/usr/bin/env python3
"""
Diarizace + alignment — přidá label mluvčího (moderátor/řečník) k segmentům transkriptu.

1. AssemblyAI diarizace → utterances s labelem A/B (ignorujeme její text, jen labely + časy).
2. Alignment po čase → každý segment transkriptu dostane speaker label.
3. Identifikace: první mluvčí = moderátor (začíná rozhovor), druhý = řečník (host).

Výstup: diarization.json v adresáři interview + print reportu.

Použití:
  python3 scripts/diarize-align.py --only-slug bobby-blaze
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"

AA_KEY = None
for line in (ROOT / ".env.local").read_text().splitlines():
    if line.startswith("ASSEMBLYAI_API_KEY="):
        AA_KEY = line.split("=", 1)[1].strip().strip('"').strip("'")
        break

UPLOAD = "https://api.assemblyai.com/v2/upload"
TRANSCRIPT = "https://api.assemblyai.com/v2/transcript"


def download_audio(vid, out):
    import subprocess
    r = subprocess.run(["yt-dlp", "-x", "--audio-format", "mp3", "--audio-quality", "5",
                        "-o", str(out), "--no-warnings", "--no-progress", "--no-update",
                        "--cookies-from-browser", "chrome",
                        f"https://www.youtube.com/watch?v={vid}"], capture_output=True, text=True, timeout=300)
    return Path(str(out) + ".mp3") if Path(str(out) + ".mp3").exists() else None


def aa_upload(path):
    data = path.read_bytes()
    req = urllib.request.Request(UPLOAD, data=data, headers={"Authorization": AA_KEY, "Content-Type": "application/octet-stream"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read())["upload_url"]


def aa_diarize(url):
    body = json.dumps({"audio_url": url, "speaker_labels": True, "language_detection": True}).encode()
    req = urllib.request.Request(TRANSCRIPT, data=body, headers={"Authorization": AA_KEY, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        tid = json.loads(r.read())["id"]
    for _ in range(120):
        time.sleep(3)
        req = urllib.request.Request(f"{TRANSCRIPT}/{tid}", headers={"Authorization": AA_KEY})
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.loads(r.read())
        if d["status"] in ("completed", "error"):
            return d
    return d


def align(segments, utterances):
    """Každý segment → speaker label (překryv; jinak nejbližší utterance)."""
    out = []
    for s in segments:
        t0, t1 = s["start"], s["end"]
        mid = (t0 + t1) / 2
        best = None
        best_overlap = 0
        best_dist = 1e9
        for u in utterances:
            u0, u1 = u["start"] / 1000, u["end"] / 1000
            ov = max(0, min(t1, u1) - max(t0, u0))
            if ov > best_overlap:
                best_overlap = ov
                best = u["speaker"]
            d = max(u0 - mid, mid - u1, 0)
            if d < best_dist:
                best_dist = d
                best_fallback = u["speaker"]
        s = dict(s)
        s["speaker"] = best if best is not None else best_fallback
        out.append(s)
    return out


def main():
    slug = None
    if "--only-slug" in sys.argv:
        slug = sys.argv[sys.argv.index("--only-slug") + 1]
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_") and (d / "transcript.json").exists())
    if slug:
        dirs = [d for d in dirs if slug in d.name]

    for d in dirs:
        meta = json.loads((d / "meta.json").read_text())
        vid = meta.get("youtubeId")
        title = meta.get("title", d.name)[:50]
        data = json.loads((d / "transcript.json").read_text())
        segs = data.get("segments", [])

        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            mp3 = download_audio(vid, Path(tmp) / "a")
            if not mp3:
                print(f"  ✗ {title} — audio fail")
                continue
            url = aa_upload(mp3)
            aa = aa_diarize(url)
        if aa.get("status") != "completed":
            print(f"  ✗ {title} — diarizace fail: {aa.get('status')}")
            continue

        utterances = aa.get("utterances") or []
        if not utterances:
            print(f"  ✗ {title} — 0 utterances")
            continue

        # identifikace: první mluvčí = moderátor, ostatní = řečníci (může být víc hostů)
        from collections import Counter
        dur = Counter()
        for u in utterances:
            dur[u["speaker"]] += (u["end"] - u["start"]) / 1000
        total = sum(dur.values())
        # minoritní mluvčí (<3 % času = šum) → sloučit do nejbližšího; hosty NEslučovat
        main = [spk for spk, d in dur.items() if d / total >= 0.03]
        if not main:
            main = [spk for spk, _ in dur.most_common(1)]
        main_set = set(main)
        for u in utterances:
            if u["speaker"] not in main_set:
                t = (u["start"] + u["end"]) / 2 / 1000
                nearest = min(main, key=lambda m: min(abs(t - x["start"]/1000) for x in utterances if x["speaker"] == m))
                u["speaker"] = nearest
        # první mluvčí = moderátor, všichni ostatní = řečníci (z MERGED utterances)
        dur2 = Counter()
        for u in utterances:
            dur2[u["speaker"]] += (u["end"] - u["start"]) / 1000
        moderator = utterances[0]["speaker"]
        speakers = {moderator: "moderator"}
        for spk in dur2:
            if spk != moderator:
                speakers[spk] = "recnik"

        labeled = align(segs, utterances)
        # report
        from collections import Counter
        cnt = Counter(s.get("speaker") for s in labeled)
        print(f"  ✓ {title}: {len(utterances)} utterances, mapování mluvčích: {speakers}")
        print(f"     segmenty: {dict(cnt)}")

        # zapiš diarization.json
        out = {"speakers": speakers, "utterances": utterances,
               "segments": labeled}
        (d / "diarization.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")

    print("\nHotovo.")


if __name__ == "__main__":
    main()
