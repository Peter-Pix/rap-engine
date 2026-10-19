#!/usr/bin/env python3
"""Ověření "X - Topic" kanálů důkazem hudby (ne title-match).

Kritérium (3 vrstvy):
  1. channels.list: title == "<jméno> - Topic" (nebo jméno + " - Topic")
  2. playlistItems na uploads playlistu (UU...): musí mít reálně nahraná videa
  3. konzistence: počet uploadů > 0

--verify soubor.json  → ověří kandidáty ze souboru, vypíše verdikty
"""
import json, os, sys, time, urllib.request, urllib.parse, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT = os.path.join(ROOT, "content", "entities")
KEY = [l.split("=", 1)[1].strip().strip('"').strip("'")
       for l in open(os.path.join(ROOT, ".env.local"), encoding="utf-8")
       if l.startswith("YOUTUBE_API_KEY=")][0]
UNITS = {"n": 0}

def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower().strip()

def api(path, params):
    p = dict(params); p["key"] = KEY
    url = "https://www.googleapis.com/youtube/v3/" + path + "?" + urllib.parse.urlencode(p)
    UNITS["n"] += 1
    return json.load(urllib.request.urlopen(url, timeout=30))

def verify(cid, name):
    ch = api("channels", {"part": "snippet,statistics,contentDetails", "id": cid})
    if not ch.get("items"):
        return None, "kanál neexistuje", 0
    it = ch["items"][0]
    title = it["snippet"]["title"]
    nt = norm(title).replace("- topic", "").strip()
    if nt != norm(name):
        return None, f"title mismatch ({title})", 0
    upl = it.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")
    if not upl:
        return None, "žádný uploads playlist", 0
    try:
        pl = api("playlistItems", {"part": "snippet", "maxResults": "50", "playlistId": upl})
        n = len(pl.get("items", []))
    except Exception:
        return None, "uploads nedostupné (kanál bez hudby)", 0
    if n == 0:
        return None, "prázdný uploads", 0
    return {"id": cid, "title": title,
            "subs": int(it["statistics"].get("subscriberCount") or 0),
            "uploads": n}, None, n

def main():
    src = sys.argv[sys.argv.index("--verify") + 1]
    data = json.load(open(src, encoding="utf-8"))
    ok, rej = {}, []
    for aid, rec in sorted(data.items()):
        found = rec.get("found")
        if not found:
            rej.append((aid, rec.get("name"), "nenalezeno"))
            continue
        res, why, n = verify(found["id"], rec["name"])
        if res:
            ok[aid] = {**res, "name": rec["name"]}
            print(f"  OK   {rec['name']}: {res['title']} ({res['uploads']} uploads, {res['subs']} subs)")
        else:
            rej.append((aid, rec["name"], why))
            print(f"  REJ  {rec['name']}: {why}")
        time.sleep(0.5)
    out = src.replace(".json", "-verified.json")
    json.dump(ok, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nOK {len(ok)} | REJ {len(rej)} | units {UNITS['n']} → {out}")
    for r in rej:
        print("   -", r)

if __name__ == "__main__":
    main()
