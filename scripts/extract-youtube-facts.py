#!/usr/bin/env python3
"""Fáze 3.2 — YouTube interview → signály (claimy k ověření).

Stáhne transkripty interview s CZ/SK rappery z faktografických kanálů a
extrahuje SIGNÁLY (claimy) — NIKOLI fakta. Každý claim musí být ověřen
proti autoritě (Wikipedia/Discogs/DB), než se zapíše.

Kanály (faktografické, ověřené): BangerTV, very nice, Real Talk, THE MAG.

STRATEGIE (lekce z banu 16.10.2026):
  - NEPOUŽÍVÁ YouTube Data API kvótu → nekonkuruje kanálovému backfillu
  - transkripty přes `yt-dlp --write-auto-subs` (oficiální nástroj)
    → respektuje YouTube throttling, má vlastní rate limity
    → starý `youtube-transcript-api` (scraping) byl ZDROJ banu, vyřazen
  - max 5 videí/den + jitter 3-5s → interview nepotřebujeme hromadně
  - volitelně --cookies soubor pro autentizaci (snižuje ban risk)

Použití:
  python3 scripts/extract-youtube-facts.py [--artist "Ektor"] [--limit N] [--write]
  python3 scripts/extract-youtube-facts.py --artist Ektor --cookies cookies.txt
"""
import json, os, subprocess, sys, re, unicodedata, time, random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, ".data", "youtube-claims.json")
TMP = os.path.join(ROOT, ".tmp", "yt-subs")

MAX_VIDEOS = 5          # hard denní limit (free tier, nekonkuruje kanálům)
THROTTLE = 4.0
JITTER = 1.5

# KANÁLY + jejich rappeři (ověřeno ručně 16.10.)
KNOWN = {
    "Ektor": ["VJHoL83kFms", "eYnL00iZy5I"],      # BangerTV + very nice
    "Hard Rico": ["V3haWN5zn28"],                 # Real Talk
    "Smack One": ["4k3cZ2rTZcc"],                 # THE MAG
    "PTK": ["uGb8EhXgzpM"],                       # THE MAG
    "Rytmus": ["yNrmCuo3Lm0"],                    # THE MAG
}

ARTISTS = ["Ektor", "Hard Rico", "Smack", "Smack One", "Separ", "PTK", "Rytmus",
           "Momo", "Kontrafakt", "Yzomandias", "Sharlota", "Sergei Barracuda",
           "Loko Loko", "Tony Blakk", "Mikýř", "Decky", "Hugo Toxxx", "Dollar Prync"]

def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()

def ytdlp_search(q, n=3):
    r = subprocess.run(
        ["yt-dlp", f"ytsearch{n}:{q}", "--get-id", "--get-title",
         "--no-warnings", "--quiet"],
        capture_output=True, text=True, timeout=60)
    lines = [l for l in r.stdout.strip().split("\n") if l]
    out = []
    for i in range(0, len(lines) - 1, 2):
        out.append({"title": lines[i], "id": lines[i + 1]})
    return out

def fetch_transcript_ytdlp(vid, cookies=None):
    """Stáhne auto-subtitly přes yt-dlp (oficiální, respektuje throttling).

    Vrací dict {ok, text, lang} nebo {ok:False, err}.
    """
    os.makedirs(TMP, exist_ok=True)
    out_tpl = os.path.join(TMP, f"{vid}.%(ext)s")
    cmd = ["yt-dlp", "--skip-download", "--write-auto-subs",
           "--sub-langs", "cs,sk", "--sub-format", "vtt",
           "--no-warnings", "--quiet", "-o", out_tpl]
    if cookies and os.path.exists(cookies):
        cmd += ["--cookies", cookies]
    cmd += [f"https://www.youtube.com/watch?v={vid}"]

    try:
        subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    except subprocess.TimeoutExpired:
        return {"ok": False, "err": "yt-dlp timeout"}

    # najdi vygenerovaný .vtt
    vtt = None
    for ext in (".cs.vtt", ".sk.vtt", ".vtt"):
        cand = os.path.join(TMP, f"{vid}{ext}")
        if os.path.exists(cand):
            vtt = cand
            break
    if not vtt:
        return {"ok": False, "err": "no cs/sk subtitles (auto-subs unavailable)"}

    text = parse_vtt(vtt)
    os.remove(vtt)   # úklid
    if not text:
        return {"ok": False, "err": "empty transcript"}
    return {"ok": True, "text": text, "lang": "cs/sk", "n": len(text)}

def parse_vtt(path):
    """Parsuje VTT → čistý text (odstraní časové značky a cue headers)."""
    out = []
    for line in open(path, encoding="utf-8", errors="replace"):
        line = line.strip()
        if not line or "-->" in line or line == "WEBVTT":
            continue
        if line.startswith("NOTE") or line.startswith("Kind:") or line.startswith("Language:"):
            continue
        # přeskoč cue indexy (čisté číslice)
        if line.isdigit():
            continue
        out.append(line)
    return " ".join(out)

# SIGNÁLOVÉ VZORY (claimy s čísly/featy/lokacemi)
YEAR_RE = re.compile(r"\b(19\d\d|20\d\d)\b")
LOC_KW = ["Kladno", "Praha", "Praze", "Brno", "Ostrava", "Bratislava", "Košice",
          "Cheb", "Liberec", "Zlín", "Česko", "Česk", "Slovensko", "Slovensk",
          "Handlová", "Lučenec"]

def extract_signals(text):
    """Vytáhne signály: okna (sliding window) kolem klíčových faktů.

    Transkripty auto-gen NEMAJÍ interpunkci → nelze splitnout po větách.
    Místo toho: najít klíčové značky (rok/feat/album/lokace) a vzít okolí.
    """
    signals = []
    seen = set()
    low = norm(text)
    marks = []
    for m in YEAR_RE.finditer(text):
        marks.append(m.start())
    for kw in ["feat", "feature", "host"]:
        for m in re.finditer(kw, low):
            marks.append(m.start())
    for kw in ["album", "deska", "desku", "track", "singl", "platina", "O2"]:
        for m in re.finditer(kw, low):
            marks.append(m.start())
    marks = sorted(set(marks))
    for i in marks:
        lo = max(0, i - 150)
        hi = min(len(text), i + 200)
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
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    cookies = sys.argv[sys.argv.index("--cookies") + 1] if "--cookies" in sys.argv else None
    artists = ARTISTS if not only else [only]

    res = {}
    if os.path.exists(OUT):
        res = json.load(open(OUT, encoding="utf-8"))

    processed = 0
    for a in artists:
        if limit and len(res) >= limit:
            break
        if processed >= MAX_VIDEOS:
            print(f"\nSTOP: dosažen denní limit {MAX_VIDEOS} videí. Pokračuj zítra.")
            break
        print(f"\n=== {a} ===", flush=True)
        vids = KNOWN.get(a, [])
        if not vids:
            for q in [f"{a} rozhovor rap", f"{a} interview rap"]:
                for it in ytdlp_search(q, 3):
                    if it["id"] not in vids:
                        vids.append(it["id"])
                if vids:
                    break

        res[a] = {"videos": []}
        for vid in vids[:3]:
            if processed >= MAX_VIDEOS:
                break
            tr = fetch_transcript_ytdlp(vid, cookies)
            processed += 1
            if tr.get("ok"):
                sig = extract_signals(tr["text"])
                res[a]["videos"].append({"id": vid, "signals": sig,
                                         "n_signals": len(sig)})
                print(f"  {vid}: {tr['n']} znaků, {len(sig)} signálů", flush=True)
            else:
                res[a]["videos"].append({"id": vid, "error": tr.get("err")})
                print(f"  {vid}: ERR {tr.get('err')}", flush=True)
            # throttle s jitterem
            time.sleep(THROTTLE + random.uniform(-JITTER, JITTER))

        json.dump(res, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    print(f"\nDONE: {len(res)} umělců → {OUT}")

if __name__ == "__main__":
    main()
