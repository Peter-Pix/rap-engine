#!/usr/bin/env python3
"""
Analýza rozhovorů → kapitoly + hlavní témata + lingvistický profil (DeepSeek Flash 4.1).

Uloží `analysis.json` k interview entitě (chapters s timestampy, topics, linguistic).
Idempotentní — přeskočí, co už analysis.json má (pokud není --force).

Použití:
  python3 scripts/analyze-interviews.py --limit N
  python3 scripts/analyze-interviews.py --only-slug <slug>
  python3 scripts/analyze-interviews.py --force
"""
import json, re, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
OLLAMA = "http://localhost:11434/v1/chat/completions"
MODEL = "deepseek-v4.1-flash:cloud"

PROMPT = (
    "Jsi analytik českého/slovenského rapového rozhovoru. Níže je přepis s timestampy "
    "[sekundy] na začátku každé řádky. Udělej z něj:\n"
    "1. CHAPTERS — tematické kapitoly (kde začíná/končí které téma). Jen hlavní bloky, max 10.\n"
    "2. TOPICS — o čem se nejvíc mluvilo, s orientační váhou v procentech (odhad, součet ~100).\n"
    "3. LINGUISTIC — objektivní profil mluvčího: styl, průměrná délka vět, nejčastější slova/fráze, "
    "vulgarita, anglicismy, odhad unikátní vs celková slova.\n"
    "Vrať JEN JSON (bez markdownu):\n"
    '{"chapters":[{"topic":"...","start":s,"end":s}],'
    '"topics":[{"topic":"...","weight":40}],'
    '"linguistic":{"style":"...","avg_sentence_words":N,"top_phrases":["..."],"notes":"..."}}\n\n'
    "PŘEPIS:\n{text}"
)


def analyze(text):
    prompt = PROMPT.replace("{text}", text)
    body = json.dumps({"model": MODEL, "messages": [{"role": "user", "content": prompt}], "temperature": 0.2}).encode()
    req = urllib.request.Request(OLLAMA, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as r:
        out = json.loads(r.read().decode())["choices"][0]["message"]["content"]
    m = re.search(r"\{.*\}", out, re.DOTALL)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except Exception:
        return None


def build_text(segs, max_chars=40000):
    lines, used = [], 0
    for s in segs:
        t = (s.get("text") or "").strip()
        if not t:
            continue
        line = f"[{int(s['start'])}s] {t}"
        if used + len(line) > max_chars:
            break
        lines.append(line)
        used += len(line)
    return "\n".join(lines)


def main():
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_") and (d / "transcript.json").exists())
    if "--force" not in sys.argv:
        dirs = [d for d in dirs if not (d / "analysis.json").exists()]
    if "--only-slug" in sys.argv:
        s = sys.argv[sys.argv.index("--only-slug") + 1]
        dirs = [d for d in dirs if s in d.name]
    if "--limit" in sys.argv:
        dirs = dirs[: int(sys.argv[sys.argv.index("--limit") + 1])]

    ok = fail = 0
    for i, d in enumerate(dirs):
        data = json.loads((d / "transcript.json").read_text())
        text = build_text(data.get("segments", []))
        if len(text) < 500:
            continue
        res = analyze(text)
        if res is None:
            fail += 1
            print(f"  ✗ {d.name}")
            continue
        (d / "analysis.json").write_text(json.dumps(res, ensure_ascii=False, indent=2) + "\n")
        ok += 1
        nch = len(res.get("chapters", []))
        print(f"  ✓ [{i+1}/{len(dirs)}] {d.name[:50]}: {nch} kapitol")
    print(f"\nHotovo: {ok} OK, {fail} fail")


if __name__ == "__main__":
    main()
