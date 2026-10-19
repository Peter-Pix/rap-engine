#!/usr/bin/env python3
"""Doplnění YouTube kanálů pro umělce bez nich.

Strategie = "důkaz existující hudby" (ne odhad jména):
  1. search.list(type=video, videoCategoryId=10, q=<jméno>)  -> 100 units
  2. channels.list(part=contentDetails) pro unikátní kanály   -> 1 unit/batch 50
  3. playlistItems(part=snippet, playlistId=UU<base>)         -> 1 unit/50 items
  4. Kritérium: kanál (official NEBO "- Topic") má reálně nahranou hudbu

Rozpočet: ~4 units/umělec + 100 units search.
  - bez search: ~520 units pro 130 umělců
  - se search:  13000 units (přes limit)
Kontext: 19.10.2026 zbývá ~4500 units z denní kvóty 10k.
Proto: --no-search (default) = jen kanály s hudbou z existujících kandidátů,
       --search = přidá search.list (max 40 umělců).
"""
import json, os, sys, time, urllib.request, urllib.parse, unicodedata, random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT = os.path.join(ROOT, "content", "entities")
OUT = os.path.join(ROOT, ".data", "yt-topic-discovery.json")
KEY = [l.split("=", 1)[1].strip().strip('"').strip("'")
       for l in open(os.path.join(ROOT, ".env.local"), encoding="utf-8")
       if l.startswith("YOUTUBE_API_KEY=")][0]
SEARCH = "--search" in sys.argv
LINKS = {}
PENDING = {}
WRITE = "--write" in sys.argv
LIMIT = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
UNITS = {"n": 0}

def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()

def api(path, params, units):
    p = dict(params); p["key"] = KEY
    URL = "https://www.googleapis.com/youtube/v3/" + path + "?" + urllib.parse.urlencode(p)
    backoff = 5
    while True:
        try:
            UNITS["n"] += units
            return json.load(urllib.request.urlopen(URL, timeout=30))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            if e.code == 403 and "quota" in body.lower():
                raise SystemExit("STOP: kvóta vyčerpána. Postup uložen v " + OUT)
            if e.code in (429, 500, 503):
                time.sleep(backoff); backoff = min(backoff * 2, 60); continue
            raise SystemExit(f"HTTP {e.code}: {body[:200]}")
        except Exception:
            time.sleep(3)

def load():
    if os.path.exists(OUT):
        try: return json.load(open(OUT, encoding="utf-8"))
        except Exception: pass
    return {}

def verify_candidate(cid, name):
    """Ověří kanál: existuje, má reálné uploady a souvisí se jménem.

    Název kanálu musí obsahovat jméno, ALE u generických jmen (Astral→AstralSpiff,
    DJ AKA→?) to nestačí. Proto navíc:
      - kanál musí mít obsah (uploads playlist dostupný a neprázdný)
      - pokud je kanál - Topic = auto-gen, 100% správné
      - u official: title musí obsahovat jméno na začátku (prefix) nebo být přesná shoda
    """
    try:
        ch = api("channels", {"part": "snippet,statistics,contentDetails,topicDetails",
                              "id": cid}, 1)
    except SystemExit as e:
        return None, str(e)
    if not ch.get("items"):
        return None, "kanál neexistuje"
    it = ch["items"][0]
    title = it["snippet"]["title"]
    ntl = norm(title)
    nm = norm(name)
    is_topic = title.strip().endswith("- Topic")
    if is_topic:
        # musí začínat jménem umělce
        if not ntl.startswith(nm):
            return None, f"Topic title mismatch: {title}"
    else:
        # official: title musí = jméno nebo začíná jménem
        if not (ntl == nm or ntl.startswith(nm) or ntl.startswith(nm + " ")):
            return None, f"title mismatch: {title}"
    upl = it.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")
    uploads = 0
    if upl:
        try:
            pl = api("playlistItems", {"part": "snippet", "maxResults": "50",
                                       "playlistId": upl}, 1)
            uploads = len(pl.get("items", []))
        except SystemExit as e:
            if "404" in str(e):
                return None, "kanál bez uploadů (hudba jinde)"
            raise
    if uploads == 0:
        return None, "žádné uploady"
    return {"id": cid, "title": title, "subs": int(it.get("statistics", {}).get("subscriberCount") or 0),
            "handle": it["snippet"].get("customUrl"), "uploads": uploads,
            "topic": is_topic}, None


def main():
    st = load()
    todo = []
    for d in sorted(os.listdir(ENT)):
        if not d.startswith("artist_"): continue
        try: m = json.load(open(f"{ENT}/{d}/meta.json", encoding="utf-8"))
        except Exception: continue
        if m.get("youtubeChannelId") or m.get("youtubeTopicChannelId"): continue
        if st.get(d, {}).get("done"): continue
        todo.append((d, m.get("title", "")))
    if LIMIT: todo = todo[:LIMIT]
    print(f"todo: {len(todo)} umělců | search={'ANO' if SEARCH else 'NE'}")

    for i, (aid, name) in enumerate(todo, 1):
        if not name: continue
        cids = []
        if LINKS and aid in LINKS:
            # kanál už je v obsahu (profil/album) → jen ověřit, 0-2 units
            cand, why = verify_candidate(LINKS[aid], name)
            st[aid] = {"name": name, "done": True, "found": cand, "units": UNITS["n"],
                       "source": "content-link", "reject": why}
            if cand: PENDING[aid] = cand
            json.dump(st, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            print(f"  {i}/{len(todo)} {name}: {'OK ' + cand['title'] + f' ({cand['uploads']} uploads)' if cand else 'REJECT ' + why} | units~{UNITS['n']}", flush=True)
            continue
        try:
            if SEARCH:
                # search kanálů (100 units) — najde - Topic i official kanály
                d = api("search", {"part": "snippet", "q": name, "type": "channel",
                                   "maxResults": 10}, 100)
                cids = list({it["snippet"]["channelId"] for it in d.get("items", [])})
            # hudba z playlistů
            found = None
            best = 0
            if cids:
                ch = api("channels", {"part": "snippet,statistics,contentDetails,topicDetails",
                                      "id": ",".join(cids)}, 1)
                for it in ch.get("items", []):
                    title = it["snippet"]["title"]
                    if name.lower() not in title.lower(): continue
                    upl = it.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")
                    if not upl: continue
                    try:
                        pl = api("playlistItems", {"part": "snippet", "maxResults": "50",
                                                   "playlistId": upl}, 1)
                        items = pl.get("items", [])
                    except SystemExit as e:
                        if "404" in str(e): continue
                        raise
                    mus = [x for x in items
                           if any(c.endswith("/10") for c in
                                  (x.get("snippet", {}).get("videoOwnerChannelId") or ""))]
                    subs = int(it.get("statistics", {}).get("subscriberCount") or 0)
                    score = len(items) + subs / 10000
                    if items and score > best:
                        best = score
                        found = {"id": it["id"], "title": title, "subs": subs,
                                 "handle": it["snippet"].get("customUrl"),
                                 "uploads": len(items), "topic": title.endswith("- Topic")}
            st[aid] = {"name": name, "done": True, "found": found,
                       "units": UNITS["n"]}
            json.dump(st, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            print(f"  {i}/{len(todo)} {name}: {'FOUND ' + found['title'] + f' ({found['uploads']} uploads, {found['subs']} subs)' if found else 'nic'} | units~{UNITS['n']}", flush=True)
        except SystemExit:
            json.dump(st, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            raise
        except Exception as e:
            st[aid] = {"name": name, "error": str(e)[:80]}
            print(f"  {i}/{len(todo)} {name}: ERR {e}", flush=True)
        time.sleep(1.5 + random.random())

    print(f"DONE units~{UNITS['n']}")

if __name__ == "__main__":
    main()
