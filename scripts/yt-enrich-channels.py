#!/usr/bin/env python3
"""Rozšířený profil YouTube kanálů + playlisty (alba).

Pro každý kanál v artist meta.json:
  - channels.list (1 unit): handle, country, createdAt, banner, keywords, topicCategories
  - playlists.list (1 unit): seznam playlistů (alba/kompilace) s ID

Výstup: .data/yt-channel-profiles.json (report) + volitelně --write do meta.json
        (jen youtubeHandle / youtubeCountry / youtubeCreatedAt / youtubePlaylists)

Usage:
  python3 scripts/yt-enrich-channels.py           # dry-run
  python3 scripts/yt-enrich-channels.py --write
  python3 scripts/yt-enrich-channels.py --limit 20
"""
import json, os, sys, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT = os.path.join(ROOT, "content", "entities")
KEY = [l.split("=", 1)[1].strip().strip('"').strip("'")
       for l in open(os.path.join(ROOT, ".env.local"), encoding="utf-8")
       if l.startswith("YOUTUBE_API_KEY=")][0]
WRITE = "--write" in sys.argv
LIMIT = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 10**9
UNITS = 0


def api(path, params):
    global UNITS
    p = dict(params); p["key"] = KEY
    UNITS += 1
    url = "https://www.googleapis.com/youtube/v3/" + path + "?" + urllib.parse.urlencode(p)
    return json.load(urllib.request.urlopen(url, timeout=30))


def main():
    targets = []  # (artist_id, channel_id, is_topic)
    for d in sorted(os.listdir(ENT)):
        if not d.startswith("artist_"):
            continue
        mp = os.path.join(ENT, d, "meta.json")
        if not os.path.exists(mp):
            continue
        m = json.load(open(mp, encoding="utf-8"))
        if m.get("youtubeChannelId"):
            targets.append((d, m["youtubeChannelId"], False))
        elif m.get("youtubeTopicChannelId"):
            targets.append((d, m["youtubeTopicChannelId"], True))

    print(f"kanálů k obohacení: {len(targets)} | limit: {LIMIT}")
    report, written = {}, 0
    for i, (aid, cid, is_topic) in enumerate(targets[:LIMIT], 1):
        try:
            ch = api("channels", {"part": "snippet,statistics,brandingSettings,topicDetails",
                                  "id": cid})
        except Exception as e:
            print(f"  {i:3d}. {aid}: channels FAIL {str(e)[:50]}")
            continue
        if not ch.get("items"):
            print(f"  {i:3d}. {aid}: kanál neexistuje")
            continue
        it = ch["items"][0]
        sn = it["snippet"]
        rec = {
            "id": cid,
            "title": sn["title"],
            "handle": sn.get("customUrl"),
            "country": sn.get("country"),
            "createdAt": sn.get("publishedAt", "")[:10],
            "subs": int(it["statistics"].get("subscriberCount") or 0),
            "videos": int(it["statistics"].get("videoCount") or 0),
            "views": int(it["statistics"].get("viewCount") or 0),
            "keywords": (it.get("brandingSettings", {}).get("channel", {}).get("keywords") or "")[:200],
            "topics": it.get("topicDetails", {}).get("topicCategories", []),
            "isTopic": is_topic,
            "playlists": [],
        }
        try:
            pls = api("playlists", {"part": "snippet,contentDetails",
                                    "channelId": cid, "maxResults": "50"})
            for p in pls.get("items", []):
                if p["snippet"]["title"] in ("Uploads", "uploads"):
                    continue
                rec["playlists"].append({
                    "id": p["id"],
                    "title": p["snippet"]["title"],
                    "count": p["contentDetails"].get("itemCount", 0),
                })
        except Exception as e:
            rec["playlistsError"] = str(e)[:60]

        report[aid] = rec
        print(f"  {i:3d}. {rec['title'][:32]:34s} {rec['subs']:>8d} subs | "
              f"{len(rec['playlists']):2d} playlistů | {rec['country'] or '?'} | {rec['createdAt']}")

        if WRITE:
            mp = os.path.join(ENT, aid, "meta.json")
            m = json.load(open(mp, encoding="utf-8"))
            prefix = "youtubeTopic" if is_topic else "youtube"
            m[prefix + "Handle"] = rec["handle"]
            m[prefix + "Country"] = rec["country"]
            m[prefix + "CreatedAt"] = rec["createdAt"]
            m[prefix + "VideoCount"] = rec["videos"]
            if rec["playlists"]:
                m[prefix + "Playlists"] = rec["playlists"]
            with open(mp, "w", encoding="utf-8") as f:
                json.dump(m, f, ensure_ascii=False, indent=2)
                f.write("\n")
            written += 1

    out = os.path.join(ROOT, ".data", "yt-channel-profiles.json")
    old = {}
    if os.path.exists(out):
        try:
            old = json.load(open(out, encoding="utf-8"))
        except Exception:
            pass
    old.update(report)
    json.dump(old, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    print(f"\n{'ZAPSÁNO' if WRITE else 'DRY-RUN'}: {len(report)} profilů "
          f"({'zapsáno ' + str(written) if WRITE else 'nic nezapsáno'}) | units: {UNITS}")
    print(f"report: {out}")


if __name__ == "__main__":
    main()
