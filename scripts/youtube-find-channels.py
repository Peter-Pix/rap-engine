#!/usr/bin/env python3
"""Fáze 3.2 — YouTube kanály umělců (kvóta-safe, free tier 10k units/den).

Najde oficiální YouTube kanál + `- Topic` kanál pro každého umělce.

KVÓTOVÝ ROZPOČET (free tier = 10 000 units/den):
  search.list = 100 units | channels.list = 1 unit
  Default 80 search/den = ~8160 units. NIKDY nezvyšovat nad 90.

STRATEGIE (lekce z banu 16.10.2026 + false-positive auditu 17.10.):
  - search jen pro umělce bez youtubeChannelId (resume)
  - checkpoint po každém, throttle 7s + jitter
  - channels.list jen u kandidátů (úspora units)
  - OFFICIAL ověření: handle/title MUSÍ obsahovat norm(jméno) — jinak
    falešný match (Kali→kali.espanol, Kato→katogameplays, Pain→zahraniční).
    Při nejistotě zapíšeme JEN topic kanál (auto-gen, vždy správně).

Použití:
  python3 scripts/youtube-find-channels.py [--write] [--limit N] [--only NAME] [--max-search N]
"""
import json, os, sys, urllib.request, urllib.parse, time, unicodedata, random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT = os.path.join(ROOT, "content", "entities")
OUT = os.path.join(ROOT, ".data", "youtube-channels.json")

WRITE = "--write" in sys.argv
ONLY = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
LIMIT = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
MAXSEARCH = int(sys.argv[sys.argv.index("--max-search") + 1]) if "--max-search" in sys.argv else 80

THROTTLE = 7.0
JITTER = 2.0
SEARCH_UNITS = 100
CHANNEL_UNITS = 1

def getkey():
    for line in open(os.path.join(ROOT, ".env.local"), encoding="utf-8"):
        if line.startswith("YOUTUBE_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("YOUTUBE_API_KEY není v .env.local")

YT_KEY = __import__("os").environ.get("YT_API_KEY", "") or getkey()

def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()

def load_done():
    if os.path.exists(OUT):
        try:
            return json.load(open(OUT, encoding="utf-8"))
        except Exception:
            return {}
    return {}

def yt(url):
    backoff = 5
    while True:
        try:
            req = urllib.request.Request(url)
            r = urllib.request.urlopen(req, timeout=20)
            return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(backoff)
                backoff = min(backoff * 2, 60)
                continue
            if e.code == 403:
                body = e.read().decode("utf-8", "replace")
                if "quota" in body.lower() or "quotaExceeded" in body:
                    raise SystemExit("STOP: denní kvóta vyčerpána. Stav uložen, --resume naváže.")
            raise
        except Exception:
            time.sleep(3)
            backoff = min(backoff * 2, 60)

def search_channels(q):
    d = yt("https://www.googleapis.com/youtube/v3/search?" + urllib.parse.urlencode(
        {"part": "snippet", "q": q, "type": "channel", "maxResults": 10, "key": YT_KEY}))
    return d.get("items", [])

def channel_detail(cid):
    d = yt("https://www.googleapis.com/youtube/v3/channels?" + urllib.parse.urlencode(
        {"part": "snippet,statistics,topicDetails", "id": cid, "key": YT_KEY}))
    it = d.get("items", [])
    return it[0] if it else None

def handle_matches(handle, name):
    """Ověří, že handle kanálu patří umělci (prefix-based, ne přesný token).

    Logika: handle začíná jménem umělce (povoluje přípony tv/official/_one).
    Blacklist cizích/fan signálů odfiltruje false positives.

    Příklady:
      Ektor → @ektortv ✅ (prefix "ektor")
      Kali  → @kali.espanol ❌ (".espanol" blacklist)
      Pain  → @pain ❌ (country SE chytí jinde)
      Sakito→ @sakito_edits11 ❌ ("edits" blacklist)
    """
    if not handle:
        return False
    h = norm(handle).lstrip("@")
    nm = norm(name).replace(" ", "")
    # blacklist cizích jazyků a fan/edit signálů
    for bad in (".espanol", ".es", ".com", ".fr", ".de", ".it", ".pt", ".ru", ".pl",
                 "edits", "edit", "fan", "clip", "archive", "shorts", "vlog", "reupload",
                 "gameplay", "game", "plays"):
        if bad in h:
            return False
    # prefix match: handle začíná jménem (povoluje přípony)
    # např. "ektortv".startswith("ektor") = True
    if h.startswith(nm):
        return True
    # víceslovná jména: handle začíná prvním tokenem
    first = nm.split(" ")[0] if " " in nm else nm
    if len(first) >= 3 and h.startswith(first):
        return True
    return False

def pick_channel(items, name):
    """Vybere official + topic s přísným ověřením handle.

    OFFICIAL = přesná title shoda A handle obsahuje jméno (jinak false positive).
    TOPIC = auto-gen "X - Topic" (vždy správně).
    """
    nm = norm(name)
    topic = None
    official = None
    official_subs = 0

    # 1) topic kanál = auto-gen
    for it in items:
        tn = norm(it["snippet"].get("title", ""))
        if tn.startswith(nm) and "topic" in tn and len(tn) <= len(nm) + 8:
            if not topic:
                topic = it["snippet"]["channelId"]
            break

    # 2) official = přesná title shoda + handle match
    for it in items:
        tn = norm(it["snippet"].get("title", ""))
        if tn == nm:
            cid = it["snippet"]["channelId"]
            det = channel_detail(cid)   # 1 unit
            if det:
                handle = det["snippet"].get("customUrl", "")
                tc = det.get("topicDetails", {}).get("topicCategories") or []
                subs = int(det.get("statistics", {}).get("subscriberCount") or 0)
                country = det.get("snippet", {}).get("country", "")
                # RAP/HIP-HOP kategorie (ne jen obecná "Music" — odfiltruje metal/rock/anime)
                rap = any("hip" in c.lower() or "rap" in c.lower() for c in tc)
                # PŘÍSNÉ ověření: handle match A (rap kategorie NEBO CZ/SK country)
                # cizí country (SE, US, ...) u generického jména = false positive
                if handle_matches(handle, name) and (rap or country in ("CZ", "SK")):
                    official = cid
                    official_subs = subs
                    break
            break

    conf = "high" if (official and official_subs and official_subs > 1000) else (
        "ambiguous" if official else "none"
    )
    return {"official": official, "topic": topic,
            "official_subs": official_subs, "conf": conf}

def main():
    artists = {}
    for d in os.listdir(ENT):
        if not d.startswith("artist_"):
            continue
        try:
            m = json.load(open(f"{ENT}/{d}/meta.json", encoding="utf-8"))
        except Exception:
            continue
        if m.get("youtubeChannelId"):
            continue
        artists[d] = m.get("title", "")

    if ONLY:
        artists = {k: v for k, v in artists.items()
                   if ONLY.lower() in v.lower() or ONLY.lower() in k.lower()}
        print(f"Filtr --only={ONLY}: {len(artists)}")

    items = list(artists.items())
    if LIMIT:
        items = items[:LIMIT]
    items = items[:MAXSEARCH]

    res = load_done()
    todo = [(k, v) for k, v in items if k not in res]
    if len(items) - len(todo):
        print(f"Resume: přeskočeno {len(items) - len(todo)} už zpracovaných")

    found = 0; nochan = 0; err = 0; units = 0
    t0 = time.time()

    for i, (aid, name) in enumerate(todo, 1):
        if not name:
            continue
        try:
            chans = search_channels(name)
            units += SEARCH_UNITS
            p = pick_channel(chans, name)
            res[aid] = {"name": name, "official": p["official"], "topic": p["topic"],
                        "conf": p["conf"], "official_subs": p.get("official_subs")}

            if p["official"] or p["topic"]:
                found += 1
                if p["official"]:
                    det = channel_detail(p["official"])
                    units += CHANNEL_UNITS
                    if det:
                        res[aid]["subs"] = det.get("statistics", {}).get("subscriberCount")
                        res[aid]["handle"] = det["snippet"].get("customUrl")
            else:
                nochan += 1

            if WRITE and (p["official"] or p["topic"]):
                fp = f"{ENT}/{aid}/meta.json"
                m = json.load(open(fp, encoding="utf-8"))
                changed = False
                if p["official"] and not m.get("youtubeChannelId"):
                    m["youtubeChannelId"] = p["official"]
                    m["youtubeUrl"] = f"https://www.youtube.com/channel/{p['official']}"
                    changed = True
                if p["topic"] and not m.get("youtubeTopicChannelId"):
                    m["youtubeTopicChannelId"] = p["topic"]
                    changed = True
                if changed:
                    json.dump(m, open(fp, "w", encoding="utf-8"),
                              indent=2, ensure_ascii=False)
                    open(fp, "a").write("\n")

        except SystemExit:
            raise
        except Exception as e:
            err += 1
            res[aid] = {"name": name, "error": str(e)[:60]}

        json.dump(res, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"  {i}/{len(todo)} {name}: conf={res[aid].get('conf')} "
              f"(found={found} nochan={nochan} err={err} units~{units})", flush=True)
        time.sleep(THROTTLE + random.uniform(-JITTER, JITTER))

    print(f"\nDONE: found={found} | nochan={nochan} | err={err} | "
          f"units~{units} | {time.time()-t0:.0f}s")

if __name__ == "__main__":
    main()
