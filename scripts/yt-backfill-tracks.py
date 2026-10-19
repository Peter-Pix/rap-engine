#!/usr/bin/env python3
"""Backfill metadat track videí z YouTube (videos.list, 1 unit / 50 ID).

Proč: 424 tracků má v meta.json youtube.{id,...} ale channel='' views=0.
Import z července views nikdy netahal. Navíc část videí je smazaná.

Stavy:
  - live        → doplní channel/channelId/views/uploadDate/duration/title
  - unavailable → video už neexistuje (smazané/soukromé) → status

Usage:
  python3 scripts/yt-backfill-tracks.py            # dry-run, jen report
  python3 scripts/yt-backfill-tracks.py --write    # zapíše do meta.json
"""
import json, os, sys, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT = os.path.join(ROOT, "content", "entities")
KEY = [l.split("=", 1)[1].strip().strip('"').strip("'")
       for l in open(os.path.join(ROOT, ".env.local"), encoding="utf-8")
       if l.startswith("YOUTUBE_API_KEY=")][0]
WRITE = "--write" in sys.argv
UNITS = 0


def api(path, params):
    global UNITS
    p = dict(params); p["key"] = KEY
    UNITS += 1
    url = "https://www.googleapis.com/youtube/v3/" + path + "?" + urllib.parse.urlencode(p)
    return json.load(urllib.request.urlopen(url, timeout=30))


def iso_dur(s):
    """PT3M18S -> 198"""
    import re
    m = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", s or "")
    if not m:
        return None
    h, mi, se = (int(x or 0) for x in m.groups())
    return h * 3600 + mi * 60 + se


def main():
    tracks = []  # (dir, video_id)
    for d in sorted(os.listdir(ENT)):
        if not d.startswith("track_"):
            continue
        mp = os.path.join(ENT, d, "meta.json")
        if not os.path.exists(mp):
            continue
        try:
            m = json.load(open(mp, encoding="utf-8"))
        except Exception:
            continue
        vid = (m.get("youtube") or {}).get("id")
        if vid:
            tracks.append((d, vid, m))

    ids = sorted({v for _, v, _ in tracks})
    print(f"tracků s video ID: {len(tracks)} | unikátních ID: {len(ids)}")

    live = {}
    for i in range(0, len(ids), 50):
        batch = ids[i:i + 50]
        r = api("videos", {"part": "snippet,statistics,contentDetails", "id": ",".join(batch)})
        for it in r.get("items", []):
            live[it["id"]] = it
        print(f"  batch {i//50+1}: {len(r.get('items', []))}/{len(batch)} nalezeno")

    dead = [v for v in ids if v not in live]
    print(f"\nživých: {len(live)} | mrtvých: {len(dead)} | units: {UNITS}")

    changed = 0
    for d, vid, m in tracks:
        yt = m.get("youtube") or {}
        it = live.get(vid)
        if it:
            sn, st, cd = it["snippet"], it["statistics"], it["contentDetails"]
            new = {
                "id": vid,
                "title": sn["title"],
                "channel": sn["channelTitle"],
                "channelId": sn["channelId"],
                "views": int(st.get("viewCount") or 0),
                "uploadDate": sn["publishedAt"][:10],
                "duration": iso_dur(cd.get("duration")),
                "status": "live",
            }
            if yt.get("isOfficial") is not None and "isOfficial" not in new:
                for k in ("isOfficial", "isLyricVideo", "isLive"):
                    if k in yt:
                        new[k] = yt[k]
        else:
            new = {"id": vid, "status": "unavailable"}
        if new != yt:
            changed += 1
            if WRITE:
                m["youtube"] = new
                with open(os.path.join(ENT, d, "meta.json"), "w", encoding="utf-8") as f:
                    json.dump(m, f, ensure_ascii=False, indent=2)
                    f.write("\n")
    print(f"\n{'ZAPSÁNO' if WRITE else 'DRY-RUN'}: {changed} tracků ke změně | celkem units: {UNITS}")


if __name__ == "__main__":
    main()
