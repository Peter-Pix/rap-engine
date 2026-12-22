#!/usr/bin/env python3
"""Discogs import producentských kreditů (PR4/PR kredity) — vyžaduje DISCOGS_TOKEN.

Pro každé album s extraMeta.discogsReleaseId:
  - stáhne /releases/{id} (rate limit 1,1 s),
  - vytáhne role Producer / Co-producer z release extraartists i tracklist extraartists,
  - namapuje skladby podle pozic/titulů,
  - doplní PRODUCED_BY vazby, zdroj release URL a případně založí chybějící
    producent entity (jen s doloženým jménem + Discogs artist URL).

Default DRY-RUN. Report: reports/discogs-credits.json
"""
from __future__ import annotations

import argparse
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
REPORT = ROOT / "reports" / "discogs-credits.json"
PRODUCER_ROLES = {"producer", "co-producer", "co producer", "coproducer"}


def norm(s: str) -> str:
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()


def compact(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", norm(s))


def clean_discogs_name(name: str) -> str:
    """Odstraní Discogs disambiguaci typu 'Dorian (31)'."""
    return re.sub(r"\s*\(\d+\)\s*$", "", str(name or "")).strip()


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-")[:60]


def load_token() -> str:
    for line in (ROOT / ".env.local").read_text().splitlines():
        if line.startswith("DISCOGS_TOKEN="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("DISCOGS_TOKEN chybí v .env.local")


def discogs_get(url: str, token: str):
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "4rap.cz/1.0 +https://4rap.cz", "Authorization": f"Discogs token={token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return {"__err__": f"HTTP {e.code}: {e.read().decode()[:150]}"}
    except Exception as e:
        return {"__err__": str(e)}


def parse_positions(tracks: str) -> list[str]:
    if not tracks:
        return []
    return [p.strip() for p in re.split(r"[,;]", tracks) if p.strip()]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--create-producers", action="store_true", help="Založit chybějící producent entity (jinak jen report)")
    parser.add_argument("--only-imported", action="store_true", help="Jen alba s importBatch")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--offset", type=int, default=0)
    args = parser.parse_args()
    token = load_token()
    cache = json.loads(CACHE.read_text())

    # index jmen → existující producent/artist entity (včetně aliasů a variací)
    by_name: dict[str, str] = {}
    for eid, e in cache.items():
        if e.get("type") in ("producer", "artist"):
            by_name.setdefault(compact(e.get("title", "")), eid)
    for eid, e in cache.items():
        if e.get("type") not in ("producer", "artist"):
            continue
        em = e.get("extraMeta") or {}
        names = list(em.get("aliases") or []) + list(em.get("nameVariations") or []) + [em.get("realName")]
        for n in names:
            if n:
                by_name.setdefault(compact(n), eid)
    # Ruční mapy tam, kde Discogs vystupuje pod jiným jménem než naše entita
    by_name.setdefault(compact("Reseted Hoe"), "artist_resetedh")

    applied: list[dict] = []
    created_producers: dict[str, dict] = {}
    skipped: list[dict] = []

    albums = [(eid, (e.get("extraMeta") or {}).get("discogsReleaseId")) for eid, e in cache.items()
              if e.get("type") == "album" and (e.get("extraMeta") or {}).get("discogsReleaseId")
              and (not args.only_imported or (e.get("extraMeta") or {}).get("importBatch"))]
    albums = sorted(albums)
    albums = albums[args.offset: args.offset + args.limit] if args.limit else albums[args.offset:]

    for album_id, release_id in albums:
        data = discogs_get(f"https://api.discogs.com/releases/{release_id}", token)
        time.sleep(1.1)
        if "__err__" in data:
            skipped.append({"album": album_id, "reason": data["__err__"]})
            continue

        tracklist = [t for t in data.get("tracklist", []) if t.get("type_") == "track"]
        our_tracks = [cache[t] for t in (cache[album_id].get("outbound") or {}).get("HAS_TRACK", []) if t in cache]
        # pozice → náš track (podle normalizovaného titulu / prefixu)
        def match_track(position_label: str | None):
            if position_label is None:
                return our_tracks
            matches = []
            idx = None
            if position_label.isdigit():
                idx = int(position_label) - 1
            if idx is not None and 0 <= idx < len(our_tracks):
                matches = [our_tracks[idx]]
            if not matches:
                for t in our_tracks:
                    if norm(t.get("title", "")).startswith(norm(position_label)):
                        matches.append(t)
                        break
            return matches

        # sběr kreditů: (pozice|None=all, name, discogs artist id)
        credits: list[tuple[str | None, str, int | None]] = []
        for a in data.get("extraartists", []):
            role = str(a.get("role", "")).lower()
            if role not in PRODUCER_ROLES:
                continue
            raw_name = a.get("anv") or a.get("name", "")
            name = clean_discogs_name(raw_name)
            for pos in (parse_positions(a.get("tracks", "")) or [None]):
                credits.append((pos, name, a.get("id")))
        for t in tracklist:
            for a in t.get("extraartists", []) or []:
                role = str(a.get("role", "")).lower()
                if role in PRODUCER_ROLES:
                    raw_name = a.get("anv") or a.get("name", "")
                    credits.append((str(t.get("position", "")) or None, clean_discogs_name(raw_name), a.get("id")))

        release_url = f"https://www.discogs.com/release/{release_id}"
        for pos, name, discogs_artist_id in credits:
            if not name:
                continue
            producer_id = by_name.get(compact(name))
            if not producer_id:
                if not args.create_producers:
                    skipped.append({"album": album_id, "reason": f"producent '{name}' není v DB", "name": name, "discogs_id": discogs_artist_id})
                    continue
                slug = f"producer_{slugify(name)}"
                if not any(e.get("slug") == slugify(name) and e.get("type") == "producer" for e in cache.values()):
                    created_producers[slug] = {
                        "id": slug, "type": "producer", "title": name, "slug": slugify(name),
                        "description": f"{name} — producent (Discogs).",
                        "verification": "partial",
                        "sourceUrls": {"discogs": f"https://www.discogs.com/artist/{discogs_artist_id}"} if discogs_artist_id else {},
                    }
                producer_id = slug
                by_name[compact(name)] = producer_id

            matched_tracks = match_track(pos)
            for t in matched_tracks:
                rel_path = ENT / t["id"] / "relations.json"
                meta_path = ENT / t["id"] / "meta.json"
                if not rel_path.exists():
                    continue
                rel = json.loads(rel_path.read_text())
                if producer_id in (rel.get("producers") or []):
                    continue
                rel.setdefault("producers", []).append(producer_id)
                meta = json.loads(meta_path.read_text())
                extra = meta.setdefault("extraMeta", {})
                sources = extra.setdefault("sources", [])
                if release_url not in sources:
                    sources.append(release_url)
                extra["creditSource"] = f"discogs:{release_id}"
                applied.append({"track": t["id"], "album": album_id, "producer": name, "producer_id": producer_id, "role": "Producer"})
                if args.apply:
                    rel_path.write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
                    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")

    if args.apply:
        for slug, meta in created_producers.items():
            d = ENT / slug
            if d.exists():
                continue
            d.mkdir(parents=True)
            (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
            (d / "relations.json").write_text(json.dumps({
                "albums": [], "artists": [], "genres": [], "influencedBy": [], "labels": [],
                "locations": [], "moods": [], "partOf": [], "related": [], "scenes": [],
                "styles": [], "themes": [], "tracks": [],
            }, ensure_ascii=False, indent=2) + "\n")
            (d / "entity.mdx").write_text(f"## O producentovi\n\n{meta['title']} je producent. Kredit doložen na Discogs.\n")

    report = {
        "mode": "apply" if args.apply else "dry-run",
        "albums": len(albums),
        "applied_credits": len(applied),
        "new_producers": sorted(created_producers.keys()),
        "applied": applied,
        "skipped": skipped,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"mode": report["mode"], "albums": len(albums), "credits": len(applied), "new_producers": len(created_producers), "skipped": len(skipped)}, ensure_ascii=False))
    unmatched = sorted({s.get("name") for s in skipped if s.get("name")})
    for n in unmatched[:15]:
        print("UNMATCHED producer:", n)
    for s in skipped[:5]:
        print("SKIP", s["album"], s["reason"])
    if not args.apply:
        print("DRY-RUN — pro zápis použij --apply")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
