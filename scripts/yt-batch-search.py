#!/usr/bin/env python3
"""Dávkové hledání Topic kanálů pro umělce bez YT (search.list, 100 units/umělec).

Kvóta-safe: checkpoint po každém umělci, --max-searches tvrdý strop,
dry-run default. Nikdy nepřekročí strop, i když kvóta ještě je.

Ověření (3 vrstvy, title match NESTAČÍ):
  1. title == '<jméno> - Topic' (nebo '<jméno>')
  2. uploads playlist má reálná videa
  3. hudební důkaz: topicCategories obsahuje Music NEBO playlisty vypadají jako alba
     → bez hudebního důkazu = REJECT (chrání proti Abdé/Pretorian/J2000)

Usage:
  python3 scripts/yt-batch-search.py --max-searches 20            # dry-run
  python3 scripts/yt-batch-search.py --max-searches 20 --write
"""
import json, os, sys, time, random, unicodedata, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT = os.path.join(ROOT, "content", "entities")
STATE = os.path.join(ROOT, ".data", "yt-batch-search-state.json")
KEY = [l.split("=", 1)[1].strip().strip('"').strip("'")
       for l in open(os.path.join(ROOT, ".env.local"), encoding="utf-8")
       if l.startswith("YOUTUBE_API_KEY=")][0]
WRITE = "--write" in sys.argv
MAX = int(sys.argv[sys.argv.index("--max-searches") + 1]) if "--max-searches" in sys.argv else 10
UNITS = 0


def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower().strip()


def keyn(s):
    return norm(s).replace(" ", "").replace("-", "").replace("$", "").replace("_", "")


def api(path, params, units):
    global UNITS
    p = dict(params); p["key"] = KEY
    time.sleep(7 + random.uniform(0, 3))          # throttle 7-10s
    UNITS += units
    url = "https://www.googleapis.com/youtube/v3/" + path + "?" + urllib.parse.urlencode(p)
    return json.load(urllib.request.urlopen(url, timeout=30))


def music_evidence(ch):
    """True = kanál má hudební obsah. Chrání proti jmenovcům."""
    it = ch["items"][0]
    topics = [t.lower() for t in it.get("topicDetails", {}).get("topicCategories", [])]
    if any("music" in t for t in topics):
        return True, "topic:Music"
    return False, "bez Music tématu (podezřelé)"


def try_artist(aid, name):
    """Vrátí (record|None, důvod)."""
    q = name + " - topic"
    sr = api("search", {"part": "snippet", "q": q, "type": "channel", "maxResults": "8"}, 100)
    nm = keyn(name)
    cands = [(it["snippet"]["channelId"], it["snippet"]["title"]) for it in sr.get("items", [])]
    # title match: přesně jméno, nebo jméno + " - Topic"
    cands = [(c, t) for c, t in cands if keyn(t).replace("topic", "").strip() == nm]
    if not cands:
        return None, "žádný title match"

    valid = []
    for cid, title in cands:
        try:
            ch = api("channels", {"part": "snippet,statistics,contentDetails,topicDetails",
                                  "id": cid}, 1)
        except Exception:
            continue
        if not ch.get("items"):
            continue
        it = ch["items"][0]
        upl = it.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")
        if not upl:
            continue
        try:
            pl = api("playlistItems", {"part": "snippet", "maxResults": "50", "playlistId": upl}, 1)
            n = len(pl.get("items", []))
        except Exception:
            n = 0
        if n == 0:
            continue
        ok, why = music_evidence(ch)
        if not ok:
            continue
        valid.append({
            "id": cid, "title": title, "subs": int(it["statistics"].get("subscriberCount") or 0),
            "uploads": n, "evidence": why, "name": name,
        })
    if not valid:
        return None, "kandidát bez hudebního důkazu"
    best = max(valid, key=lambda v: v["subs"])
    return best, None


def main():
    state = {"done": [], "rejected": {}}
    if os.path.exists(STATE):
        state = json.load(open(STATE, encoding="utf-8"))

    have = set()
    todo = []
    for d in sorted(os.listdir(ENT)):
        if not d.startswith("artist_"):
            continue
        mp = os.path.join(ENT, d, "meta.json")
        if not os.path.exists(mp):
            continue
        m = json.load(open(mp, encoding="utf-8"))
        if m.get("youtubeTopicChannelId") or m.get("youtubeChannelId"):
            have.add(d)
        elif d in state["done"]:
            have.add(d)
        else:
            todo.append((d, m["title"], m.get("youtubeTopicChannelId"), m.get("youtubeChannelId")))

    todo = [t for t in todo if t[2] is None and t[3] is None]
    print(f"bez YT: {len(todo)} | max searches: {MAX} (= {MAX*100} units max)")
    print(f"checkpoint: {len(state['done'])} hotovo, {len(state['rejected'])} zamítnuto\n")

    found = 0
    for i, (aid, name, _, _) in enumerate(todo[:MAX], 1):
        try:
            rec, why = try_artist(aid, name)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                print(f"  ⛔ KVÓTA VYČERPÁNA po {i-1} umělcích — checkpoint uložen")
                break
            rec, why = None, f"HTTP {e.code}"
        if rec:
            found += 1
            print(f"  {i:3d}. OK   {name:24s} → {rec['title'][:26]:28s} "
                  f"{rec['subs']:>7d} subs | {rec['uploads']:2d} up | {rec['evidence']}")
        else:
            state["rejected"][aid] = why
            print(f"  {i:3d}. --   {name:24s} → {why}")
        state["done"].append(aid)
        if WRITE and rec:
            mp = os.path.join(ENT, aid, "meta.json")
            m = json.load(open(mp, encoding="utf-8"))
            m["youtubeTopicChannelId"] = rec["id"]
            m["youtubeTopicUrl"] = f"https://www.youtube.com/channel/{rec['id']}"
            m["youtubeTopicSubs"] = rec["subs"]
            with open(mp, "w", encoding="utf-8") as f:
                json.dump(m, f, ensure_ascii=False, indent=2); f.write("\n")
        json.dump(state, open(STATE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        time.sleep(1)

    print(f"\n{'ZAPSÁNO' if WRITE else 'DRY-RUN'}: nalezeno {found} | "
          f"searchů {min(len(todo), MAX)} | units ~{UNITS}")


if __name__ == "__main__":
    main()
