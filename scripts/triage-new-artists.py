#!/usr/bin/env python3
"""Triage nových interpretů: kdo je zahraniční host bez alba (archiv kandidát)."""
from __future__ import annotations

import json
import re
import time
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
HTTP = Path("/tmp/4rap-discogs-cache")
OUT = ROOT / "reports" / "new-artists-triage.json"
OUT_MD = ROOT / "reports" / "new-artists-triage.md"
CZ = ("czech", "slovak", "czechoslovak", "prague", "praha", "brno", "bratislava", "ostrava", "plzen", "košice", "kosice")
FOREIGN = ("american", "u.s.", "united states", "british", "english rapper", "german", "french", "canadian", "australian", "dutch", "swedish", "norwegian", "italian", "spanish", "polish", "russian", "ukrainian", "nigerian", "south african", "jamaican", "brazilian", "mexican", "japanese")


def load_token() -> str:
    for line in (ROOT / ".env.local").read_text().splitlines():
        if line.startswith("DISCOGS_TOKEN="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("token")


def get_cached(did: int, token: str):
    HTTP.mkdir(parents=True, exist_ok=True)
    p = HTTP / f"artists_{did}.json"
    if p.exists():
        return json.loads(p.read_text())
    req = urllib.request.Request(
        f"https://api.discogs.com/artists/{did}",
        headers={"User-Agent": "4rap.cz/1.0 +https://4rap.cz", "Authorization": f"Discogs token={token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read())
    except Exception as e:  # noqa: BLE001
        data = {"__err__": str(e)}
    p.write_text(json.dumps(data, ensure_ascii=False))
    time.sleep(1.05)
    return data


def main() -> int:
    token = load_token()
    cache = json.loads(CACHE.read_text())
    artists = []
    for eid, e in cache.items():
        if e.get("type") != "artist":
            continue
        if (e.get("publishedAt") or "") < "2026-12-20":
            continue
        albums = len((e.get("outbound") or {}).get("HAS_ALBUM") or [])
        artists.append((eid, e, albums))
    results = []
    for eid, e, albums in artists:
        m = json.loads((ENT / eid / "meta.json").read_text())
        did = m.get("discogsId") or (m.get("extraMeta") or {}).get("discogsId")
        if not did:
            continue
        a = get_cached(int(did), token)
        text = " ".join(str(a.get("profile") or "").lower().split()) if isinstance(a, dict) else ""
        urls = " ".join(a.get("urls") or []) if isinstance(a, dict) else ""
        hay = f"{text} {urls}".lower()
        cz = any(k in hay for k in CZ)
        foreign = any(k in hay for k in FOREIGN)
        results.append({
            "id": eid,
            "title": e.get("title"),
            "albums": albums,
            "image": bool(e.get("image")),
            "discogsId": did,
            "profile": text[:220],
            "czSignal": cz,
            "foreignSignal": foreign,
            "archived": False,
        })
    candidates = [r for r in results if r["albums"] == 0 and r["foreignSignal"] and not r["czSignal"]]
    unknown = [r for r in results if r["albums"] == 0 and not r["foreignSignal"] and not r["czSignal"]]
    report = {
        "newArtists": len(results),
        "noAlbum": sum(1 for r in results if r["albums"] == 0),
        "foreignCandidates": len(candidates),
        "unknown": len(unknown),
        "candidates": candidates,
        "unknownSample": unknown[:40],
    }
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    lines = [
        "# Triage nových interpretů (22. 12. 2026)", "",
        f"- nových interpretů: **{len(results)}**",
        f"- bez alba: **{report['noAlbum']}**",
        f"- zahraniční kandidáti (profil bez CZ/SK signálu): **{len(candidates)}**",
        f"- neznámí (bez signálu): **{len(unknown)}**",
        "", "## Zahraniční kandidáti", "",
    ]
    for r in candidates[:120]:
        lines.append(f"- {r['title']} ({r['discogsId']}) — {r['profile'][:120]}")
    OUT_MD.write_text("\n".join(lines) + "\n")
    print(json.dumps({k: report[k] for k in ("newArtists", "noAlbum", "foreignCandidates", "unknown")}, ensure_ascii=False))
    for r in candidates[:30]:
        print("FOREIGN", r["title"], r["discogsId"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
