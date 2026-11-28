#!/usr/bin/env python3
"""Spot-check: ověřit vzorek kandidátů na YouTube (CZ rap je na YT vždy).

Čte YOUTUBE_API_KEY z .env.local, hledá (artist + title) na YouTube a hlásí,
jestli má track stopu. Jen report, nic nemění.
"""

import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def get_key() -> str:
    env = ROOT / ".env.local"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("YOUTUBE_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return os.environ.get("YOUTUBE_API_KEY", "")


def yt_search(query: str, key: str) -> list[dict]:
    q = urllib.parse.urlencode({
        "part": "snippet",
        "q": query,
        "type": "video",
        "maxResults": "3",
        "key": key,
    })
    req = urllib.request.Request("https://www.googleapis.com/youtube/v3/search?" + q)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read()).get("items", [])
    except Exception as e:
        print(f"  ! yt err: {e}", file=sys.stderr)
        return []


def main() -> int:
    key = get_key()
    if not key:
        print("YOUTUBE_API_KEY nenalezen")
        return 2

    cands = json.loads((ROOT / ".data" / "fake-track-candidates.json").read_text())
    # vyber vzorek napříč interprety
    seen = set()
    sample = []
    for c in cands:
        if c["artist"] and c["artist"] not in seen and len(sample) < 14:
            seen.add(c["artist"])
            sample.append(c)

    print(f"Vzorek: {len(sample)} tracků\n")
    found = 0
    for c in sample:
        q = f'{c["artist"]} {c["track"]}'
        items = yt_search(q, key)
        if items:
            found += 1
            t = items[0]["snippet"]["title"]
            ch = items[0]["snippet"]["channelTitle"]
            print(f"✅ {c['artist']} — {c['track']}")
            print(f"    → YT: {t} | {ch}")
        else:
            print(f"❌ {c['artist']} — {c['track']} (nic na YT)")

    print(f"\nNa YouTube nalezeno: {found}/{len(sample)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
