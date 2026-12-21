#!/usr/bin/env python3
"""Doplnění identity interpretů z Discogs: realname, aliasy, variace, skupiny, URL.

Default DRY-RUN. Zápis: --apply
Report: reports/discogs-artist-enrich.json + .md
"""
from __future__ import annotations

import argparse
import json
import re
import time
import unicodedata
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
REPORT_JSON = ROOT / "reports" / "discogs-artist-enrich.json"
REPORT_MD = ROOT / "reports" / "discogs-artist-enrich.md"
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
    key = re.sub(r"[^a-zA-Z0-9]+", "_", url.split("api.discogs.com/")[-1])[:120]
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
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()
    token = load_token()
    cache = json.loads(CACHE.read_text())

    collectives = [(eid, e) for eid, e in cache.items() if e.get("type") == "collective"]
    col_by_name = {compact(clean_name(e.get("title", ""))): eid for eid, e in collectives}

    artists = [
        (eid, e) for eid, e in cache.items()
        if e.get("type") == "artist" and (e.get("discogsId") or (e.get("extraMeta") or {}).get("discogsId"))
    ]
    stats = Counter()
    updates: list[dict] = []
    conflicts: list[dict] = []
    errors: list[dict] = []

    for eid, e in artists:
        did = e.get("discogsId") or (e.get("extraMeta") or {}).get("discogsId")
        a = get_cached(f"https://api.discogs.com/artists/{did}", token)
        if "__err__" in a:
            errors.append({"artist": eid, "error": a["__err__"]})
            continue
        em = dict(e.get("extraMeta") or {})
        patch: dict = {}
        # realName
        disc_real = (a.get("realname") or "").strip()
        existing_real = (e.get("realName") or em.get("realName") or "").strip()
        placeholder = compact(existing_real) in {"neuvedeno", "nezname", "neznamy", "-"}
        if disc_real and (not existing_real or placeholder):
            patch["realName"] = disc_real
            stats["realName_filled"] += 1
        elif disc_real and existing_real and compact(disc_real) != compact(existing_real):
            conflicts.append({"artist": eid, "field": "realName", "ours": existing_real, "discogs": disc_real})
        # aliases / variations / groups
        aliases = [x.get("name") for x in a.get("aliases") or [] if x.get("name")]
        variations = a.get("namevariations") or []
        groups = [x.get("name") for x in a.get("groups") or [] if x.get("name")]
        for field, vals in (("aliases", aliases), ("nameVariations", variations), ("groups", groups)):
            merged = sorted(set([*(em.get(field) or []), *vals]))
            if merged and merged != (em.get(field) or []):
                patch[field] = merged
                stats[f"{field}_added"] += len(set(vals) - set(em.get(field) or []))
        if a.get("profile"):
            patch["discogsProfile"] = " ".join(str(a["profile"]).split())[:800]
        # URLs
        su = e.get("sourceUrls") or []
        if isinstance(su, list):
            urls = [f"https://www.discogs.com/artist/{did}"] + [u for u in (a.get("urls") or [])[:3]]
            merged_su = list(dict.fromkeys([*su, *urls]))
            if merged_su != su:
                patch["sourceUrls"] = merged_su
        # partOf collectives
        partof = set()
        for g in groups:
            cid = col_by_name.get(compact(clean_name(g)))
            if cid:
                partof.add(cid)
        rel_patch = sorted(partof) if partof else []
        if patch or rel_patch:
            updates.append({"artist": eid, "name": e.get("title"), "patch": patch, "partOf": rel_patch})

    if args.apply:
        for u in updates:
            mp = ENT / u["artist"] / "meta.json"
            m = json.loads(mp.read_text())
            for k, v in u["patch"].items():
                if k == "realName":
                    m["realName"] = v
                elif k == "sourceUrls":
                    m["sourceUrls"] = v
                else:
                    em = m.setdefault("extraMeta", {})
                    em[k] = v
            mp.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
            if u["partOf"]:
                rp = ENT / u["artist"] / "relations.json"
                r = json.loads(rp.read_text())
                arr = r.setdefault("partOf", [])
                for cid in u["partOf"]:
                    if cid not in arr:
                        arr.append(cid)
                rp.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")

    report = {
        "mode": "apply" if args.apply else "dry-run",
        "artists": len(artists),
        "updates": len(updates),
        "stats": stats,
        "conflicts": conflicts,
        "errors": errors,
        "updated": updates,
    }
    REPORT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({k: report[k] for k in ("mode", "artists", "updates", "stats")}, ensure_ascii=False))
    print("konflikty:", len(conflicts), "| chyby:", len(errors))
    for c in conflicts[:6]:
        print("CONFLICT", c)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
