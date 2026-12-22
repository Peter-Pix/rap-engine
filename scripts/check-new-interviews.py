#!/usr/bin/env python3
"""
Detekce nových interview na známých kanálech (bez cache — čte content/entities).

Pro kanály, ze kterých už máme rozhovory, stáhne poslední videa přes YouTube
Data API (YOUTUBE_API_KEY) a porovná youtubeId s existujícími interview.
Výpadek zdroje = exit 2 (ne "žádné novinky"). Výstup obsahuje ID a URL.

Usage:
  python3 scripts/check-new-interviews.py [--limit-channels N] [--max-results N]
Exit codes: 0 nic nového · 1 kandidáti · 2 výpadek/neúplný sken
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"


def args_value(name, default):
    if name in sys.argv:
        return int(sys.argv[sys.argv.index(name) + 1])
    return default


def load_existing():
    """youtubeId známých interview + kanály (channel → počet, youtubeId)."""
    channels: dict[str, list[str]] = {}
    known_ids: set[str] = set()
    for d in sorted(ENT.glob("interview_*")):
        meta_path = d / "meta.json"
        if not meta_path.exists():
            continue
        try:
            m = json.loads(meta_path.read_text())
        except Exception:
            continue
        vid = m.get("youtubeId")
        if isinstance(vid, str) and vid:
            known_ids.add(vid)
        channel = m.get("channel")
        if isinstance(channel, str) and channel:
            channels.setdefault(channel, []).append(vid or "")
    return known_ids, channels


def yt_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "4rap-scout/1.0 (contact: info@petrpiskacek.cz)"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.loads(r.read())
        if "error" in data:
            return {"__err__": data["error"].get("message", "api error")}
        return data
    except Exception as e:
        return {"__err__": str(e)}


def main():
    raise SystemExit("Catalog freeze: job paused")
    # CI: klíč jde z env (secrets). Lokálně: .env.local.
    key = os.environ.get("YOUTUBE_API_KEY", "").strip()
    if not key:
        env_path = ROOT / ".env.local"
        if env_path.exists():
            for line in env_path.read_text().splitlines():
                if line.startswith("YOUTUBE_API_KEY="):
                    key = line.split("=", 1)[1].strip().strip('"').strip("'")
                    break
    if not key:
        print("YOUTUBE_API_KEY chybí (env ani .env.local)")
        return 2

    known_ids, channels = load_existing()
    limit_channels = args_value("--limit-channels", len(channels))
    max_results = args_value("--max-results", 10)

    failures = []
    candidates = []

    for name, _vids in list(channels.items())[:limit_channels]:
        q = urllib.parse.urlencode({
            "part": "snippet", "type": "channel", "q": name, "maxResults": "1", "key": key,
        })
        found = yt_get(f"https://www.googleapis.com/youtube/v3/search?{q}")
        if "__err__" in found:
            failures.append((name, found["__err__"]))
            continue
        items = found.get("items", [])
        if not items:
            failures.append((name, "channel not found"))
            continue
        channel_id = items[0]["snippet"]["channelId"]

        q2 = urllib.parse.urlencode({
            "part": "snippet", "channelId": channel_id, "type": "video",
            "order": "date", "maxResults": str(max_results), "key": key,
        })
        recent = yt_get(f"https://www.googleapis.com/youtube/v3/search?{q2}")
        if "__err__" in recent:
            failures.append((name, recent["__err__"]))
            continue
        for item in recent.get("items", []):
            video_id = item.get("id", {}).get("videoId")
            if not video_id:
                continue
            if video_id in known_ids:
                continue
            title = item.get("snippet", {}).get("title", "")
            published = item.get("snippet", {}).get("publishedAt", "")[:10]
            candidates.append((name, title, video_id, published))

    candidates.sort(key=lambda x: x[3], reverse=True)

    print("## Nová interview k ověření\n")
    if not candidates:
        print("_Nic nového — poslední videa ze známých kanálů už máme zpracovaná._\n")
    else:
        print(f"Nalezeno **{len(candidates)}** kandidátů:\n")
        for name, title, video_id, published in candidates:
            print(f"- **{name}** — {title} ({published}) · https://www.youtube.com/watch?v={video_id}")
        print()

    if failures:
        print(f"## ⚠️ Výpadky zdrojů ({len(failures)})\n")
        for name, err in failures:
            print(f"- **{name}**: `{err}`")
        print()

    print(f"<!-- MISSING_COUNT:{len(candidates)} -->")
    print(f"<!-- SOURCE_FAILURES:{len(failures)} -->")

    if failures:
        return 2
    return 0 if not candidates else 1


if __name__ == "__main__":
    sys.exit(main())
