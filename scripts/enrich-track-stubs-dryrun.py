#!/usr/bin/env python3
"""Dry-run: obohatit tenké track stuby daty z Deezeru.

Zjištění: stubů (<200 znaků MDX) je jen 108, ne 4 704. Jsou to tracky, jejichž
jediný zdroj byl rap-monitor AI slop (generatedFrom=rap-monitor), který se
správně stripnul — zůstal jen title + primaryArtist, bez reálných faktů.

Ten skript je hledá na Deezeru podle (artist, title) a vypisuje kandidáty,
aby se daly ověřit (riziko namesake). NIC nezapisuje.
"""

import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTITIES = ROOT / "content" / "entities"

UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"}


def deezer_search(query: str, limit: int = 4) -> list[dict]:
    q = urllib.parse.urlencode({"q": query, "limit": str(limit)})
    url = "https://api.deezer.com/search?" + q
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read()).get("data", [])
    except Exception as e:
        print(f"  ! deezer err: {e}", file=sys.stderr)
        return []


def norm(s: str) -> str:
    return "".join(c.lower() for c in s if c.isalnum())


def load_title(entity_dir: Path) -> str:
    meta = entity_dir / "meta.json"
    if meta.exists():
        try:
            return json.loads(meta.read_text()).get("title", "")
        except Exception:
            pass
    return ""


def main() -> int:
    track_dirs = sorted(ENTITIES.glob("track_*"))
    stubs = []
    for d in track_dirs:
        mdx = d / "entity.mdx"
        s = mdx.read_text() if mdx.exists() else ""
        if len(s) < 200:
            stubs.append(d)

    print(f"Stubů k dohledání: {len(stubs)}\n")

    # entity title lookup (artist + track)
    entities = {d.name: load_title(d) for d in ENTITIES.glob("*_*")}

    found = 0
    for d in stubs:
        meta = json.loads((d / "meta.json").read_text()) if (d / "meta.json").exists() else {}
        rel = json.loads((d / "relations.json").read_text()) if (d / "relations.json").exists() else {}
        track = meta.get("title", "")
        artist_ids = rel.get("primaryArtist") or rel.get("primary_artist") or []
        artist = entities.get(artist_ids[0], "") if artist_ids else ""

        if not track or not artist:
            continue

        query = f'artist:"{artist}" track:"{track}"'
        res = deezer_search(query)
        if not res:
            continue

        best = res[0]
        a = (best.get("artist") or {}).get("name", "")
        t = best.get("title", "")
        alb = (best.get("album") or {}).get("title", "")
        cover = bool((best.get("album") or {}).get("cover"))
        dur = best.get("duration")

        # confidence: exact artist+title match
        exact = norm(a) == norm(artist) and norm(t) == norm(track)
        found += 1
        tag = "✅" if exact else "⚠️ "
        print(f"{tag} {track} — {artist}")
        print(f"    → {a} / {t} / alb={alb} / {dur}s / cover={cover}")

    print(f"\nDohledáno {found}/{len(stubs)} s nějakým výsledkem")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
