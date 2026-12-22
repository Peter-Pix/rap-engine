#!/usr/bin/env python3
"""Import chybějících alb z Discogs (fronta z discogs-missing-albums.csv).

Filtr: --year-from 2020 (default)
Default DRY-RUN; zápis: --apply
Report: reports/discogs-album-import.json + .md
"""
from __future__ import annotations

import argparse
import csv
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
CSV = ROOT / "reports" / "discogs-missing-albums.csv"
REPORT_JSON = ROOT / "reports" / "discogs-album-import.json"
REPORT_MD = ROOT / "reports" / "discogs-album-import.md"
HTTP_CACHE = Path("/tmp/4rap-discogs-cache")


def norm(s: str) -> str:
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()


def compact(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", norm(s))


def clean_name(name: str) -> str:
    return re.sub(r"\s*\(\d+\)\s*$", "", str(name or "")).strip()


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-")[:70]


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


def default_relations() -> dict:
    return {
        "albums": [], "artists": [], "genres": [], "influencedBy": [], "labels": [],
        "locations": [], "moods": [], "partOf": [], "related": [], "scenes": [],
        "styles": [], "themes": [], "tracks": [],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--year-from", type=int, default=2020)
    ap.add_argument("--year-to", type=int, default=2100)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()
    token = load_token()
    cache = json.loads(CACHE.read_text())

    # indexy
    artist_by_name = {}
    artists = {}
    for eid, e in cache.items():
        if e.get("type") == "artist":
            artists[eid] = e
            names = [e.get("title")]
            em = e.get("extraMeta") or {}
            names += list(em.get("aliases") or []) + list(em.get("nameVariations") or []) + [e.get("realName")]
            for n in names:
                if n:
                    artist_by_name.setdefault(compact(clean_name(n)), eid)
    label_by_name = {compact(clean_name(e.get("title", ""))): eid for eid, e in cache.items() if e.get("type") == "label"}
    genre_by_name = {compact(e.get("title", "")): eid for eid, e in cache.items() if e.get("type") == "genre"}
    style_by_name = {compact(e.get("title", "")): eid for eid, e in cache.items() if e.get("type") == "style"}
    existing_album_release_ids = {
        str((e.get("extraMeta") or {}).get("discogsReleaseId"))
        for e in cache.values() if e.get("type") == "album" and (e.get("extraMeta") or {}).get("discogsReleaseId")
    }
    existing_slugs = {e.get("slug") for e in cache.values() if e.get("type") == "album"}

    rows = [
        r for r in csv.DictReader(CSV.open())
        if r.get("year") and args.year_from <= int(r["year"]) <= args.year_to
    ]
    rows.sort(key=lambda r: (int(r["year"]), r["artist"]))
    if args.limit:
        rows = rows[: args.limit]

    created_albums, created_tracks = [], []
    planned_album_ids: set[str] = set()
    planned_track_ids: set[str] = set()
    held = []
    errors = []
    per_album_tracks = {}

    for r in rows:
        rid = int(r["release_id"])
        if str(rid) in existing_album_release_ids:
            held.append({**r, "reason": "už v DB podle release ID"})
            continue
        # interpret(i) — rozsekat kolaborace typu "A & B", "A x B", "A feat. B"
        full_hit = artist_by_name.get(compact(clean_name(r["artist"])))
        if full_hit:
            matched_artists = [full_hit]
        else:
            parts = [p for p in re.split(r"\s*(?:&|\s+x\s+|\s+a\s+|×|feat\.?|presents|,|/|\+)\s*", r["artist"], flags=re.I) if p.strip()]
            matched_artists = []
            for p in parts:
                eid_hit = artist_by_name.get(compact(clean_name(p)))
                if eid_hit and eid_hit not in matched_artists:
                    matched_artists.append(eid_hit)
        if not matched_artists:
            held.append({**r, "reason": f"interpret '{r['artist']}' není v DB"})
            continue
        artist_eid = matched_artists[0]
        data = get_cached(f"https://api.discogs.com/releases/{rid}", token)
        if "__err__" in data:
            errors.append({**r, "error": data["__err__"]})
            continue
        # validace title
        title = data.get("title") or r["title"]
        if compact(clean_name(title)) != compact(r["title"]):
            held.append({**r, "reason": f"title nesouhlasí: '{title}' vs '{r['title']}'"})
            continue
        year = data.get("year") or int(r["year"])
        album_slug = slugify(title)
        if album_slug in existing_slugs:
            album_slug = f"{album_slug}-{year}"
        base = f"album_{album_slug}"
        aid, n = base, 2
        while aid in planned_album_ids or (ENT / aid).exists():
            aid = f"{base}-{n}"
            n += 1
        planned_album_ids.add(aid)

        # labely/genres/styles
        label_ids = []
        for l in data.get("labels") or []:
            nm = clean_name(l.get("name", ""))
            if nm.lower().startswith("not on label"):
                continue
            lid = label_by_name.get(compact(nm))
            if lid and lid not in label_ids:
                label_ids.append(lid)
        genre_ids = []
        for g in data.get("genres") or []:
            gid = genre_by_name.get(compact(g))
            if gid and gid not in genre_ids:
                genre_ids.append(gid)
        style_ids = []
        for s in data.get("styles") or []:
            sid = style_by_name.get(compact(s))
            if sid and sid not in style_ids:
                style_ids.append(sid)

        tl = [t for t in data.get("tracklist", []) if t.get("type_") == "track"]
        track_ids = []
        used_track_slugs = set()
        for i, t in enumerate(tl, 1):
            ttitle = t.get("title") or f"Track {i}"
            tslug = slugify(ttitle)
            # track slug odvozený z interpreta a názvu, s dedupem
            tid_base = f"track_{slugify(artists[artist_eid]['title'])}-{tslug}"
            tid, k = tid_base, 2
            while tid in planned_track_ids or tid in used_track_slugs or (ENT / tid).exists():
                tid = f"{tid_base}-{k}"
                k += 1
            used_track_slugs.add(tid)
            planned_track_ids.add(tid)
            track_ids.append(tid)
            created_tracks.append({
                "id": tid,
                "album": aid,
                "title": ttitle,
                "position": t.get("position"),
                "duration": t.get("duration") or "",
                "artist": artist_eid,
                "labels": label_ids,
                "genres": genre_ids,
            })
        per_album_tracks[aid] = len(track_ids)
        created_albums.append({
            "id": aid,
            "release_id": rid,
            "title": title,
            "slug": aid.replace("album_", ""),
            "year": year,
            "artist": artist_eid,
            "artists": matched_artists,
            "artist_name": artists[artist_eid]["title"],
            "labels": label_ids,
            "genres": genre_ids,
            "styles": style_ids,
            "tracks": track_ids,
            "data_quality": data.get("data_quality"),
            "country": data.get("country"),
            "formats": [f.get("name") for f in data.get("formats") or []],
            "source": f"https://www.discogs.com/release/{rid}",
        })

    if args.apply:
        for a in created_albums:
            d = ENT / a["id"]
            d.mkdir(parents=True, exist_ok=True)
            meta = {
                "id": a["id"],
                "type": "album",
                "title": a["title"],
                "slug": a["slug"],
                "description": f"Album {a['artist_name']} z roku {a['year']}.",
                "publishedAt": f"{a['year']}-01-01",
                "year": a["year"],
                "verification": "partial",
                "sourceUrls": [a["source"]],
                "extraMeta": {
                    "discogsReleaseId": a["release_id"],
                    "discogsDataQuality": a["data_quality"],
                    "discogsCountry": a["country"],
                    "discogsFormats": a["formats"],
                    "importBatch": f"discography-{args.year_from}+",
                    "noindex": True,
                    "tracklistNote": "Import z Discogs — tracklist a kredity k doplnění.",
                },
            }
            (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
            rel = default_relations()
            rel["artists"] = a["artists"]
            rel["labels"] = a["labels"]
            rel["genres"] = a["genres"]
            rel["styles"] = a["styles"]
            rel["tracks"] = a["tracks"]
            (d / "relations.json").write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
            (d / "entity.mdx").write_text(
                f"## O albu\n\n{a['title']} je album {a['artist_name']} z roku {a['year']}.\n\n"
                f"## Zdroje\n\n- [Discogs]({a['source']})\n"
            )
            tracklist = {
                "albumId": a["id"],
                "title": a["title"],
                "release_date": f"{a['year']}-01-01",
                "source": "discogs",
                "sourceId": a["release_id"],
                "tracks": [],
            }
            for t in [x for x in created_tracks if x["album"] == a["id"]]:
                tracklist["tracks"].append({"title": t["title"], "position": t["position"], "duration": t["duration"]})
            (d / "tracks.json").write_text(json.dumps(tracklist, ensure_ascii=False, indent=1) + "\n")
        # tracks
        for t in created_tracks:
            album = next(a for a in created_albums if a["id"] == t["album"])
            d = ENT / t["id"]
            d.mkdir(parents=True, exist_ok=True)
            meta = {
                "id": t["id"],
                "type": "track",
                "title": t["title"],
                "slug": t["id"].replace("track_", ""),
                "description": f"„{t['title']}“ je skladba z alba {next(a['title'] for a in created_albums if a['id'] == t['album'])}.",
                "publishedAt": f"{album['year']}-01-01",
                "sourceFormat": "graph-folder",
                "verification": "partial",
                "extraMeta": {
                    "duration": t["duration"],
                    "sources": [next(a["source"] for a in created_albums if a["id"] == t["album"])],
                    "isStub": True,
                    "noindex": True,
                },
            }
            (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
            rel = {
                "primaryArtist": [t["artist"]],
                "belongsToAlbum": [t["album"]],
                "labels": t["labels"],
                "genres": t["genres"],
            }
            (d / "relations.json").write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
            (d / "entity.mdx").write_text(
                f"## O skladbě\n\n„{t['title']}“ je skladba z alba [{next(a['title'] for a in created_albums if a['id'] == t['album'])}](/{'alba'}/{next(a['slug'] for a in created_albums if a['id'] == t['album'])}).\n\n"
                f"## Zdroje\n\n- [Discogs]({next(a['source'] for a in created_albums if a['id'] == t['album'])})\n"
            )
        # artist albums
        for a in created_albums:
            p = ENT / a["artist"] / "relations.json"
            if not p.exists():
                continue
            r = json.loads(p.read_text())
            for aeid in a["artists"]:
                p2 = ENT / aeid / "relations.json"
                if not p2.exists():
                    continue
                r2 = json.loads(p2.read_text())
                arr = r2.setdefault("albums", [])
                if a["id"] not in arr:
                    arr.append(a["id"])
                    p2.write_text(json.dumps(r2, ensure_ascii=False, indent=2) + "\n")
        # label albums
        for a in created_albums:
            for lid in a["labels"]:
                p = ENT / lid / "relations.json"
                if not p.exists():
                    continue
                r = json.loads(p.read_text())
                arr = r.setdefault("albums", [])
                if a["id"] not in arr:
                    arr.append(a["id"])
                    p.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")

    report = {
        "mode": "apply" if args.apply else "dry-run",
        "yearFrom": args.year_from,
        "rows": len(rows),
        "albums": len(created_albums),
        "tracks": len(created_tracks),
        "held": held,
        "errors": errors,
        "createdAlbums": created_albums,
    }
    REPORT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    lines = [
        f"# Import alb z Discogs — {args.year_from}+ ({'apply' if args.apply else 'dry-run'})", "",
        f"- kandidátů: **{len(rows)}**",
        f"- alb k založení: **{len(created_albums)}**",
        f"- tracků: **{len(created_tracks)}**",
        f"- držených: **{len(held)}**",
        f"- chyb: **{len(errors)}**", "",
        "## Držené", "",
    ]
    for h in held:
        lines.append(f"- {h.get('artist')} — {h.get('title')} ({h.get('year')}): {h.get('reason')}")
    lines += ["", "## Alba", "", "| Rok | Interpret | Album | Tracků |", "|---|---|---|---|"]
    for a in created_albums:
        lines.append(f"| {a['year']} | {a['artist_name']} | {a['title']} | {per_album_tracks.get(a['id'], 0)} |")
    REPORT_MD.write_text("\n".join(lines) + "\n")
    print(json.dumps({"mode": report["mode"], "rows": len(rows), "albums": len(created_albums), "tracks": len(created_tracks), "held": len(held), "errors": len(errors)}, ensure_ascii=False))
    for h in held[:8]:
        print("HELD", h.get("artist"), "—", h.get("title"), ":", h.get("reason"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
