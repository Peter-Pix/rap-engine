#!/usr/bin/env python3
"""Katalogy labelů z Discogs: catalog numbers, profil, parent/sublabels, přehled releasů.

Default DRY-RUN. Zápis metadat: --apply
Report: reports/discogs-label-catalogs.json + .md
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
REPORT_JSON = ROOT / "reports" / "discogs-label-catalogs.json"
REPORT_MD = ROOT / "reports" / "discogs-label-catalogs.md"
HTTP_CACHE = Path("/tmp/4rap-discogs-cache")
MAJORS = ("universal", "warner", "sony", "emi")


def norm(s: str) -> str:
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()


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
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()
    token = load_token()
    cache = json.loads(CACHE.read_text())
    our_releases = {
        str((e.get("extraMeta") or {}).get("discogsReleaseId"))
        for e in cache.values()
        if e.get("type") == "album" and (e.get("extraMeta") or {}).get("discogsReleaseId")
    }

    labels = [
        (eid, e) for eid, e in cache.items()
        if e.get("type") == "label" and (e.get("discogsId") or (e.get("extraMeta") or {}).get("discogsId"))
    ]
    results = []
    for eid, e in labels:
        did = e.get("discogsId") or (e.get("extraMeta") or {}).get("discogsId")
        info = get_cached(f"https://api.discogs.com/labels/{did}", token)
        if "__err__" in info:
            results.append({"label": eid, "name": e.get("title"), "error": info["__err__"]})
            continue
        name = info.get("name") or e.get("title")
        is_major = any(m in norm(name) or m in norm(e.get("title", "")) for m in MAJORS)
        entries = []
        pages = 0
        if not is_major:
            for page in (1, 2, 3, 4):
                rel = get_cached(f"https://api.discogs.com/labels/{did}/releases?per_page=100&page={page}", token)
                if "__err__" in rel:
                    break
                items = rel.get("releases") or []
                entries += items
                pages += 1
                if page >= (rel.get("pagination", {}).get("pages") or 1):
                    break
        catnos = sorted({x.get("catno") for x in entries if x.get("catno") and x.get("catno").lower() != "none"})
        release_ids = {str(x.get("id")) for x in entries if x.get("id")}
        overlap = sorted(our_releases & release_ids)
        missing = [
            {"id": x.get("id"), "artist": x.get("artist"), "title": x.get("title"), "year": x.get("year"),
             "format": x.get("format"), "catno": x.get("catno")}
            for x in entries if str(x.get("id")) not in our_releases
        ]
        results.append({
            "label": eid,
            "name": name,
            "discogsId": did,
            "major": is_major,
            "pages": pages,
            "releaseCount": (info.get("releases_url") and None) or len(entries),
            "catalogNumbers": catnos,
            "overlap": overlap,
            "missingCount": len(missing),
            "missingSample": missing[:15],
            "parentLabel": (info.get("parent_label") or {}).get("name"),
            "sublabels": [x.get("name") for x in info.get("sublabels") or []],
            "profile": " ".join(str(info.get("profile") or "").split())[:400],
        })

    if args.apply:
        for r in results:
            if r.get("error"):
                continue
            p = ENT / r["label"] / "meta.json"
            m = json.loads(p.read_text())
            merged_cat = sorted(set((m.get("catalogNumbers") or []) + (r.get("catalogNumbers") or [])))
            if merged_cat:
                m["catalogNumbers"] = merged_cat
            em = m.setdefault("extraMeta", {})
            em["discogsReleaseCount"] = r.get("releaseCount")
            if r.get("parentLabel"):
                em["discogsParentLabel"] = r["parentLabel"]
            if r.get("sublabels"):
                em["discogsSublabels"] = r["sublabels"]
            if r.get("profile"):
                em["discogsProfile"] = r["profile"]
            p.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")

    report = {
        "mode": "apply" if args.apply else "dry-run",
        "labels": len(labels),
        "results": results,
        "totalMissing": sum(r.get("missingCount", 0) for r in results),
        "totalCrawled": sum(len(r.get("overlap", [])) + r.get("missingCount", 0) for r in results),
    }
    REPORT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"mode": report["mode"], "labels": len(labels), "totalMissing": report["totalMissing"], "totalCrawled": report["totalCrawled"]}, ensure_ascii=False))
    for r in results:
        print(r["label"], "|", r["name"], "| major" if r.get("major") else "", "| releases:", r.get("releaseCount"), "| missing:", r.get("missingCount"), "| catnos:", len(r.get("catalogNumbers") or []))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
