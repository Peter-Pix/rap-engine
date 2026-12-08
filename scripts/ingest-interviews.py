#!/usr/bin/env python3
"""
Ingest rozhovorů (YouTube interview) jako `interview` entity.

Fetch: YouTube Data API (search + videos) → videoId, title, channel, duration, datum.
Write: content/entities/interview_<slug>/ (meta.json + relations.json + entity.mdx).

Použití:
  python3 scripts/ingest-interviews.py            # dry-run (vypíše, co by zapsal)
  python3 scripts/ingest-interviews.py --write   # zapíše entity
"""
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache"
WRITE = "--write" in sys.argv

# (artist title, query, channel keyword)
SPECS = [
    ("Yzomandias", "MIKÝŘ X YZO - Jeden rozhovor nestačí", "Mikýřova"),
    ("Yzomandias", "Yzomandias & Decky - První oficiální rozhovor!", "THE MAG"),
    ("Viktor Sheen", "Viktor Sheen II. - RECAST", "Duklock"),
    ("Viktor Sheen", "VIKTOR SHEEN very nice podcast 75", "very nice"),
    ("Calin", "Calin - RECAST", "Duklock"),
    ("Calin", "CALIN very nice podcast 40", "very nice"),
    ("Nik Tendo", "NIK TENDO Nespoléhám na to", "Evropa 2"),
    ("Nik Tendo", "Nik Tendo NobodyListen Rozhovor PATTERNS", "THE MAG"),
    ("Ektor", "EKTOR Dostal jsem 26 platin za alba", "very nice"),
    ("Ektor", "Ektor - Chci se změnit", "Real Talk"),
    ("Ektor", "Ektor Nemyslím si, že beefy zásadně pomáhají scéně", "REFRESHER"),
    ("Pil C", "PIL C LUCA BRASSI10x RECAST", "Duklock"),
    ("Pil C", "PIL C Tento rok som sa naučil", "very nice"),
    ("Robin Zoot", "Robin Zoot Už vím kdy přestanu s hudbou", "Real Talk"),
    ("Robin Zoot", "ROBIN ZOOT Rap je dneska spíš podnikání", "very nice"),
    ("Rytmus", "RYTMUS Yzo otvoril O2 arénu odkazom na mňa", "DONFANTASTICKYPESS"),
    ("Majk Spirit", "MAJK SPIRIT JE FALEŠNÝ POPULISTA", "Filosofie Rapu"),
    ("Ego", "AUTOMAT 11 EGO", "Ruka Hore"),
]


def slugify(s):
    mapping = {
        "á": "a", "ä": "a", "č": "c", "ď": "d", "é": "e", "ě": "e",
        "í": "i", "ľ": "l", "ĺ": "l", "ň": "n", "ó": "o", "ö": "o",
        "ô": "o", "ř": "r", "š": "s", "ť": "t", "ú": "u", "ů": "u",
        "ü": "u", "ý": "y", "ž": "z",
    }
    s = s.lower()
    s = "".join(mapping.get(c, c) for c in s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def api(url):
    key = os.environ["YTKEY"]
    sep = "&" if "?" in url else "?"
    u = f"{url}{sep}key={key}"
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read())


def search(query):
    q = urllib.parse.quote(query)
    d = api(f"https://www.googleapis.com/youtube/v3/search?part=snippet&q={q}&type=video&maxResults=6&relevanceLanguage=cs&videoDuration=long")
    return d.get("items", [])


def video_detail(vid):
    d = api(f"https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id={vid}")
    items = d.get("items", [])
    if not items:
        return None
    it = items[0]
    s = it["snippet"]
    dur = it["contentDetails"]["duration"]  # ISO 8601
    secs = iso8601_to_secs(dur)
    return {
        "videoId": vid,
        "title": s["title"],
        "channel": s["channelTitle"],
        "channelId": s["channelId"],
        "publishedAt": s["publishedAt"][:10],
        "durationSeconds": secs,
    }


def iso8601_to_secs(d):
    m = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", d)
    if not m:
        return 0
    h, mi, s = (int(x or 0) for x in m.groups())
    return h * 3600 + mi * 60 + s


def load_artists():
    ent = json.loads((CACHE / "entities.json").read_text())
    out = {}
    for e in ent.values():
        if e.get("type") == "artist":
            out[unicodedata.normalize("NFD", e["title"]).encode("ascii", "ignore").decode().lower()] = e["id"]
    return out


def main():
    artists = load_artists()
    created = []

    for artist_title, query, channel_kw in SPECS:
        artist_id = None
        key = unicodedata.normalize("NFD", artist_title).encode("ascii", "ignore").decode().lower()
        if key in artists:
            artist_id = artists[key]

        items = search(query)
        best = None
        for it in items:
            ch = it["snippet"]["channelTitle"].lower()
            if channel_kw.lower() in ch:
                best = it
                break
        if best is None and items:
            best = items[0]

        if not best:
            print(f"  ⚠️ {artist_title} — {query}: NENALEZENO")
            continue

        vid = best["id"]["videoId"]
        d = video_detail(vid)
        if not d:
            print(f"  ⚠️ {artist_title} — {query}: video detail fail")
            continue

        d["artist"] = artist_title
        d["artistId"] = artist_id
        created.append(d)
        print(f"  {'✍️' if WRITE else '👀'} {artist_title} → {d['title'][:55]} | {d['channel'][:22]} | {d['durationSeconds']//60}m | {d['publishedAt']}")

        time.sleep(0.2)

    # write
    for d in created:
        if not d["artistId"]:
            print(f"  ⚠️ přeskočeno (bez artist ID): {d['title']}")
            continue
        slug = slugify(d["title"])[:80]
        iid = f"interview_{slug}"
        meta = {
            "id": iid,
            "type": "interview",
            "slug": slug,
            "title": d["title"],
            "description": f"Rozhovor s {d['artist']} — {d['channel']} ({d['publishedAt'][:4]}).",
            "publishedAt": d["publishedAt"],
            "youtubeId": d["videoId"],
            "channel": d["channel"],
            "channelUrl": f"https://www.youtube.com/channel/{d['channelId']}",
            "durationSeconds": d["durationSeconds"],
            "sourceUrls": [f"https://www.youtube.com/watch?v={d['videoId']}"],
            "verification": "verified",
        }
        rel = {
            "interviewee": [d["artistId"]],
            "mentions": [],
        }
        mdx = f"## Rozhovor\n\n[{d['title']}](https://www.youtube.com/watch?v={d['videoId']}) — rozhovor s [{d['artist']}](/raperi/{slugify(d['artist'])}), kanál {d['channel']} ({d['publishedAt'][:4]}).\n"
        if WRITE:
            p = ENT / iid
            p.mkdir(parents=True, exist_ok=True)
            (p / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
            (p / "relations.json").write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
            (p / "entity.mdx").write_text(mdx)

    print(f"\n{'Zapsáno' if WRITE else 'Dry-run'}: {len(created)} rozhovorů.")


if __name__ == "__main__":
    main()
