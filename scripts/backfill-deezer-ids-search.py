#!/usr/bin/env python3
"""
Vyhledá Deezer artist ID podle jména pro zastaralé interprety (poslední release ≤ 2024).

Dry-run: vypíše kandidáty (název | id | fanoušci) + confidence.
--write: zapíše deezerId do meta.json jen u PŘESNÉ shody (norm match) s nejvyšší fanouškovskou bází.

Usage:
  python3 scripts/backfill-deezer-ids-search.py            # dry-run
  python3 scripts/backfill-deezer-ids-search.py --write    # zápis přesných shod
"""
import json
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
UA = {"User-Agent": "Mozilla/5.0"}


def norm(s):
    s = unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def api(url, retries=3):
    for att in range(retries):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20))
        except Exception:
            time.sleep(1.5 * (att + 1))
    return {"__err__": "fail"}


def search(name):
    q = urllib.parse.quote(name)
    d = api(f"https://api.deezer.com/search/artist?q={q}&limit=8")
    if "__err__" in d:
        return []
    out = []
    for a in d.get("data", []):
        out.append({"name": a.get("name"), "id": a.get("id"), "fans": a.get("nb_fan") or 0})
    return out


def load_entities():
    return json.loads((CACHE / "entities.json").read_text())


def load_graph():
    return json.loads((CACHE / "graph.json").read_text())


def main():
    entities = load_entities()
    graph = load_graph()
    deg = {}
    for e in graph:
        deg[e["from"]] = deg.get(e["from"], 0) + 1
        deg[e["to"]] = deg.get(e["to"], 0) + 1
    artists = sorted(
        (e for e in entities.values() if e["type"] == "artist"),
        key=lambda a: -(deg.get(a["id"], 0)),
    )[:100]

    stale = []
    for a in artists:
        meta = json.loads((ENT / a["id"] / "meta.json").read_text()) if (ENT / a["id"] / "meta.json").exists() else {}
        if meta.get("deezerId"):
            continue
        albums = [entities[e["to"]] for e in graph if e["from"] == a["id"] and e["relation"] == "HAS_ALBUM"]
        yrs = [x["publishedAt"][:4] for x in albums if x.get("publishedAt") and x["publishedAt"][:4] >= "2000"]
        max_yr = max([int(y) for y in yrs], default=0)
        if max_yr <= 2024:
            stale.append(a)

    print(f"Zastaralých interpretů bez Deezer ID: {len(stale)}\n")
    exact, fuzzy, none = [], [], []
    for a in stale:
        nn = norm(a["title"])
        cands = search(a["title"])
        exact_hit = next((c for c in cands if norm(c["name"]) == nn), None)
        if exact_hit:
            exact.append((a, exact_hit, cands))
        elif cands:
            fuzzy.append((a, cands))
        else:
            none.append(a["title"])
        time.sleep(0.3)

    print("=== PŘESNÉ SHODY (zápis jen s --write) ===")
    for a, hit, cands in exact:
        others = " | ".join(f"{c['name']}({c['fans']})" for c in cands if c["id"] != hit["id"])[:80]
        print(f"  ✅ {a['title']:<22} → {hit['name']} (id {hit['id']}, {hit['fans']} fans)   alt: {others}")
        if WRITE:
            p = ENT / a["id"] / "meta.json"
            m = json.loads(p.read_text())
            m["deezerId"] = int(hit["id"])
            su = m.get("sourceUrls")
            if isinstance(su, list):
                durl = f"https://www.deezer.com/artist/{hit['id']}"
                if durl not in su:
                    su.append(durl)
                    m["sourceUrls"] = su
            p.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")

    print("\n=== FUZZY (nutno ručně) ===")
    for a, cands in fuzzy:
        print(f"  ⚠️ {a['title']}: " + " | ".join(f"{c['name']}({c['fans']})" for c in cands[:4]))

    print("\n=== ŽÁDNÝ VÝSLEDEK ===")
    print("  " + ", ".join(none) if none else "  —")


if __name__ == "__main__":
    main()
