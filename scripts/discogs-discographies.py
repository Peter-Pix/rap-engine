#!/usr/bin/env python3
"""Diskografie interpretů z Discogs: /artists/{id}/releases pro všechny s discogsId.

Výstup: reports/discogs-discographies.json + .md
Nic nemění v content/ — jen analýza a fronta kandidátů.
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".content-cache" / "entities.json"
REPORT_JSON = ROOT / "reports" / "discogs-discographies.json"
REPORT_MD = ROOT / "reports" / "discogs-discographies.md"
HTTP_CACHE = Path("/tmp/4rap-discogs-cache")


def norm(s: str) -> str:
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()


def compact(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", norm(s))


def clean_name(name: str) -> str:
    return re.sub(r"\s*\(\d+\)\s*$", "", str(name or "")).strip()


def load_token() -> str:
    for line in (ROOT / ".env.local").read_text().splitlines():
        if line.startswith("DISCOGS_TOKEN="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("DISCOGS_TOKEN chybí")


def get_cached(url: str, token: str):
    HTTP_CACHE.mkdir(parents=True, exist_ok=True)
    key = re.sub(r"[^a-zA-Z0-9]+", "_", url.split("api.discogs.com/")[-1])[:140]
    p = HTTP_CACHE / f"{key}.json"
    if p.exists():
        return json.loads(p.read_text())
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "4rap.cz/1.0 +https://4rap.cz", "Authorization": f"Discogs token={token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read())
    except urllib.error.HTTPError as e:
        data = {"__err__": f"HTTP {e.code}: {e.read().decode()[:120]}"}
    except Exception as e:  # noqa: BLE001
        data = {"__err__": str(e)}
    p.write_text(json.dumps(data, ensure_ascii=False))
    time.sleep(1.05)
    return data


def main() -> int:
    token = load_token()
    cache = json.loads(CACHE.read_text())
    artists = [
        (eid, e) for eid, e in cache.items()
        if e.get("type") == "artist" and (e.get("discogsId") or (e.get("extraMeta") or {}).get("discogsId"))
    ]

    our_ids = {
        str((e.get("extraMeta") or {}).get("discogsReleaseId"))
        for e in cache.values()
        if e.get("type") == "album" and (e.get("extraMeta") or {}).get("discogsReleaseId")
    }
    # fallback párování podle title + interpreta
    our_album_keys = set()
    for e in cache.values():
        if e.get("type") != "album":
            continue
        t = compact(e.get("title", ""))
        for aid in ((e.get("outbound") or {}).get("HAS_ARTIST", []) + (e.get("outbound") or {}).get("RELATED_ARTIST", [])):
            a = cache.get(aid)
            if a:
                our_album_keys.add((compact(a.get("title", "")), t))

    role_counts = Counter()
    per_artist = {}
    missing_main = []
    overlaps = 0
    total_entries = 0
    errors = []

    for eid, e in artists:
        did = e.get("discogsId") or (e.get("extraMeta") or {}).get("discogsId")
        entries = []
        page = 1
        while page <= 6:
            data = get_cached(f"https://api.discogs.com/artists/{did}/releases?per_page=100&page={page}", token)
            if "__err__" in data:
                errors.append({"artist": eid, "error": data["__err__"]})
                break
            batch = data.get("releases") or []
            entries += batch
            total_entries += len(batch)
            pages = data.get("pagination", {}).get("pages") or 1
            if page >= pages:
                break
            page += 1
        slim = []
        for r in entries:
            role = r.get("role") or "?"
            role_counts[role] += 1
            rid = str(r.get("id"))
            in_db = rid in our_ids
            if in_db:
                overlaps += 1
            role_main = role.lower() == "main"
            key = (compact(clean_name(r.get("artist", ""))), compact(r.get("title", "")))
            in_db = in_db or key in our_album_keys
            item = {
                "id": r.get("id"),
                "title": r.get("title"),
                "year": r.get("year"),
                "role": role,
                "artist": clean_name(r.get("artist", "")),
                "label": r.get("label"),
                "format": r.get("format"),
                "thumb": r.get("thumb"),
                "inDb": in_db,
            }
            slim.append(item)
            if role_main and not in_db:
                missing_main.append({"artist_eid": eid, "artist": e.get("title"), **item})
        per_artist[eid] = {
            "artist": e.get("title"),
            "discogsId": did,
            "total": len(slim),
            "roles": dict(Counter(x["role"] for x in slim)),
            "inDb": sum(1 for x in slim if x["inDb"]),
            "missingMain": sum(1 for x in slim if x["role"].lower() == "main" and not x["inDb"]),
            "entries": slim,
        }

    missing_by_artist = Counter()
    for m in missing_main:
        missing_by_artist[m["artist_eid"]] += 1

    report = {
        "artists": len(artists),
        "totalEntries": total_entries,
        "overlapEntries": overlaps,
        "roles": dict(role_counts),
        "perArtist": per_artist,
        "missingMain": missing_main,
        "missingMainByArtist": missing_by_artist.most_common(40),
        "errors": errors,
    }
    REPORT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")

    lines = [
        "# Discografie interpretů z Discogs (22. 12. 2026)", "",
        f"- interpretů: **{len(artists)}**",
        f"- releasů celkem: **{total_entries}**",
        f"- již v DB (release ID nebo title+artist): **{overlaps}**",
        f"- chybějících Main releasů: **{len(missing_main)}**",
        f"- chyby API: **{len(errors)}**",
        "",
        "## Role", "",
    ]
    for k, v in role_counts.most_common():
        lines.append(f"- {k}: {v}")
    lines += ["", "## Chybějící Main releasy podle interpreta (top 40)", "", "| Interpret | Chybí |", "|---|---|"]
    for eid, n in missing_by_artist.most_common(40):
        lines.append(f"| {per_artist[eid]['artist']} | {n} |")
    lines += ["", "## Vzorek chybějících Main releasů", "", "| Rok | Interpret | Album | Formát | Label |", "|---|---|---|---|---|"]
    for m in sorted(missing_main, key=lambda x: -(x.get("year") or 0))[:60]:
        lines.append(f"| {m.get('year') or '?'} | {m.get('artist')} | {m.get('title')} | {m.get('format') or ''} | {m.get('label') or ''} |")
    REPORT_MD.write_text("\n".join(lines) + "\n")
    print(json.dumps({"artists": len(artists), "entries": total_entries, "overlap": overlaps, "missingMain": len(missing_main), "errors": len(errors)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
