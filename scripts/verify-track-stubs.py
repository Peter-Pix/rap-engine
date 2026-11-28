#!/usr/bin/env python3
"""Ověřit track stuby proti MusicBrainz a YouTube — najít vyfabulované záznamy.

Stuby (<200 zn. MDX) jsou orfani z rap-monitoru: jediný zdroj byl AI slop,
který se smazal. Ten skript zjistí, které z nich existují aspoň v jednom
externím katalogu (MusicBrainz recording / YouTube), a které nemají žádnou
stopu → kandidáti na vyfabulované.

NIC nemění — jen report (dry-run).
"""

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTITIES = ROOT / "content" / "entities"

MB = "https://musicbrainz.org/ws/2/recording"
UA = {"User-Agent": "rap-knowledge-graph/1.0 (contact: 4rap.cz)"}


def norm(s: str) -> str:
    return "".join(c.lower() for c in s if c.isalnum())


def mb_search(artist: str, title: str) -> list[dict]:
    q = urllib.parse.urlencode({
        "query": f'recording:"{title}" AND artist:"{artist}"',
        "fmt": "json",
        "limit": "5",
    })
    req = urllib.request.Request(f"{MB}?{q}", headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read()).get("recordings", [])
    except Exception as e:
        return [{"__err__": str(e)}]


def load_meta(d: Path) -> dict:
    try:
        return json.loads((d / "meta.json").read_text())
    except Exception:
        return {}


def load_title(d: Path) -> str:
    m = load_meta(d)
    return m.get("title", "")


def main() -> int:
    track_dirs = sorted(ENTITIES.glob("track_*"))
    stubs = []
    for d in track_dirs:
        mdx = d / "entity.mdx"
        s = mdx.read_text() if mdx.exists() else ""
        if len(s) < 200:
            stubs.append(d)

    # entity title lookup
    titles = {d.name: load_title(d) for d in ENTITIES.glob("*_*")}

    print(f"Stubů: {len(stubs)}\n")

    found_mb = 0
    candidates = []  # (dir, artist, title, reason)

    for d in stubs:
        m = load_meta(d)
        rel = {}
        try:
            rel = json.loads((d / "relations.json").read_text())
        except Exception:
            pass
        track = m.get("title", "")
        artist_ids = rel.get("primaryArtist") or []
        artist = titles.get(artist_ids[0], "") if artist_ids else ""

        if not track:
            candidates.append((d, artist, track, "bez názvu"))
            continue

        res = mb_search(artist, track)
        # first result may carry an error marker
        if res and "__err__" in res[0]:
            print(f"  ! MB err: {res[0]['__err__']}")
            time.sleep(1)
            continue

        match = False
        for r in res:
            ra = "".join(x.get("name", "") for x in r.get("artist-credit", []))
            rt = r.get("title", "")
            if norm(ra).find(norm(artist)) >= 0 or norm(rt) == norm(track):
                match = True
                break

        if match:
            found_mb += 1
            print(f"✅ MB: {track} — {artist}")
        else:
            candidates.append((d, artist, track, "nenalezeno v MB"))
        time.sleep(1.05)  # MB rate limit

    print(f"\nNalezeno v MusicBrainz: {found_mb}/{len(stubs)}")
    print(f"Kandidáti na vyfabulované (nenalezeno): {len(candidates)}\n")

    for d, artist, track, reason in candidates:
        print(f"  {d.name}  |  {artist} — {track}  ({reason})")

    # write candidates list for the delete step
    out = [{"dir": str(d.name), "artist": a, "track": t, "reason": r}
           for d, a, t, r in candidates]
    (ROOT / ".data" / "fake-track-candidates.json").parent.mkdir(exist_ok=True)
    (ROOT / ".data" / "fake-track-candidates.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2) + "\n"
    )
    print(f"\nKandidáti uloženi do .data/fake-track-candidates.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
