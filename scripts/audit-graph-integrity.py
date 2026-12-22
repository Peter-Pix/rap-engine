#!/usr/bin/env python3
"""Read-only audit grafu: duplicity, chybějící protivazby, orphan entity.

Výstup: reports/graph-integrity-audit.json + .md
"""
from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
OUT_JSON = ROOT / "reports" / "graph-integrity-audit.json"
OUT_MD = ROOT / "reports" / "graph-integrity-audit.md"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def rel(eid: str) -> dict:
    p = ENT / eid / "relations.json"
    if not p.exists():
        return {}
    try:
        return json.loads(p.read_text())
    except Exception:
        return {}


def meta(eid: str) -> dict:
    p = ENT / eid / "meta.json"
    if not p.exists():
        return {}
    try:
        return json.loads(p.read_text())
    except Exception:
        return {}


def main() -> int:
    cache = json.loads(CACHE.read_text())
    inbound = json.loads((ROOT / ".content-cache" / "inbound.json").read_text())
    ids = set(cache)
    types = Counter(e.get("type") for e in cache.values())

    missing_refs: list[dict] = []
    for eid in ids:
        r = rel(eid)
        for key, vals in r.items():
            if not isinstance(vals, list):
                continue
            for target in vals:
                if isinstance(target, str) and target not in ids:
                    missing_refs.append({"entity": eid, "relation": key, "target": target})

    # alba
    albums = [eid for eid, e in cache.items() if e.get("type") == "album"]
    album_no_tracks, album_no_artist, album_no_label = [], [], []
    album_dup_release, album_dup_title = [], []
    rel_by_release: dict[str, list[str]] = defaultdict(list)
    rel_by_title_artist: dict[tuple[str, str], list[str]] = defaultdict(list)
    albums_by_id = {}
    for aid in albums:
        r = rel(aid)
        m = meta(aid)
        albums_by_id[aid] = (m, r)
        tracks = r.get("tracks") or []
        if not tracks:
            album_no_tracks.append(aid)
        if not (r.get("artists") or []):
            album_no_artist.append(aid)
        if not (r.get("labels") or []):
            album_no_label.append(aid)
        rid = (m.get("extraMeta") or {}).get("discogsReleaseId")
        if rid:
            rel_by_release[str(rid)].append(aid)
        artist_sig = tuple(sorted(r.get("artists") or []))
        rel_by_title_artist[(norm(m.get("title", "")), artist_sig)].append(aid)
    album_dup_release = {k: v for k, v in rel_by_release.items() if len(v) > 1}
    album_dup_title = {str(k): v for k, v in rel_by_title_artist.items() if len(v) > 1}

    # tracky
    tracks = [eid for eid, e in cache.items() if e.get("type") == "track"]
    track_no_album, track_no_artist, track_bad_slug = [], [], []
    track_dup_sig: list[str] = []
    for tid in tracks:
        r = rel(tid)
        m = meta(tid)
        if not (r.get("belongsToAlbum") or []):
            track_no_album.append(tid)
        if not (r.get("primaryArtist") or []):
            track_no_artist.append(tid)
        slug = str(m.get("slug") or "")
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            track_bad_slug.append({"track": tid, "slug": slug, "title": m.get("title")})
    # duplicitní signature v rámci alba
    for aid in albums:
        r = rel(aid)
        seen = set()
        for tid in r.get("tracks") or []:
            t = cache.get(tid)
            if not t:
                continue
            sig = (norm(t.get("title", "")), tuple(sorted((t.get("outbound") or {}).get("HAS_ARTIST") or [])))
            if sig in seen:
                track_dup_sig.append(f"{aid}: {t.get('title')}")
            seen.add(sig)

    # interpreti
    artists = [eid for eid, e in cache.items() if e.get("type") == "artist"]
    artist_dup_discogs: dict[str, list[str]] = defaultdict(list)
    artist_dup_title: dict[str, list[str]] = defaultdict(list)
    artist_missing_album_backlink: list[dict] = []
    for aid in artists:
        m = meta(aid)
        did = m.get("discogsId") or (m.get("extraMeta") or {}).get("discogsId")
        if did:
            artist_dup_discogs[str(did)].append(aid)
        artist_dup_title[norm(m.get("title", ""))].append(aid)
        r = rel(aid)
        for album_id in r.get("albums") or []:
            ar = rel(album_id)
            if aid not in (ar.get("artists") or []):
                artist_missing_album_backlink.append({"artist": aid, "album": album_id})

    # labely
    labels = [eid for eid, e in cache.items() if e.get("type") == "label"]
    label_dup_title: dict[str, list[str]] = defaultdict(list)
    label_missing_album_backlink: list[dict] = []
    for lid in labels:
        m = meta(lid)
        label_dup_title[norm(m.get("title", ""))].append(lid)
        r = rel(lid)
        for album_id in r.get("albums") or []:
            ar = rel(album_id)
            if lid not in (ar.get("labels") or []):
                label_missing_album_backlink.append({"label": lid, "album": album_id})

    # alba → track protivazba a label protivazba
    album_track_missing_backlink: list[dict] = []
    album_artist_missing_backlink: list[dict] = []
    album_label_missing_backlink: list[dict] = []
    for aid in albums:
        r = rel(aid)
        for tid in r.get("tracks") or []:
            tr = rel(tid)
            if aid not in (tr.get("belongsToAlbum") or []):
                album_track_missing_backlink.append({"album": aid, "track": tid})
        for art in r.get("artists") or []:
            ar = rel(art)
            if aid not in (ar.get("albums") or []):
                album_artist_missing_backlink.append({"album": aid, "artist": art})
        for lid in r.get("labels") or []:
            lr = rel(lid)
            if aid not in (lr.get("albums") or []):
                album_label_missing_backlink.append({"album": aid, "label": lid})

    # orphan entity (bez inbound i outbound)
    orphan = []
    for eid, e in cache.items():
        ob = e.get("outbound") or {}
        has_out = any(ob.values())
        has_in = bool(inbound.get(eid))
        if not has_out and not has_in:
            orphan.append({"id": eid, "type": e.get("type"), "title": e.get("title")})

    batch = Counter((e.get("extraMeta") or {}).get("importBatch") or "existing" for e in cache.values() if e.get("type") == "album")

    report = {
        "types": dict(types),
        "missingRefs": len(missing_refs),
        "missingRefsSample": missing_refs[:30],
        "albums": {
            "total": len(albums),
            "noTracks": len(album_no_tracks),
            "noArtist": len(album_no_artist),
            "noLabel": len(album_no_label),
            "duplicateReleaseId": album_dup_release,
            "duplicateTitleArtist": album_dup_title,
            "trackMissingBacklink": len(album_track_missing_backlink),
            "artistMissingBacklink": len(album_artist_missing_backlink),
            "labelMissingBacklink": len(album_label_missing_backlink),
        },
        "tracks": {
            "total": len(tracks),
            "noAlbum": len(track_no_album),
            "noArtist": len(track_no_artist),
            "badSlug": track_bad_slug[:30],
            "duplicateSignature": track_dup_sig[:30],
        },
        "artists": {
            "total": len(artists),
            "duplicateDiscogsId": {k: v for k, v in artist_dup_discogs.items() if len(v) > 1},
            "duplicateTitle": {k: v for k, v in artist_dup_title.items() if len(v) > 1},
            "missingAlbumBacklink": len(artist_missing_album_backlink),
        },
        "labels": {
            "total": len(labels),
            "duplicateTitle": {k: v for k, v in label_dup_title.items() if len(v) > 1},
            "missingAlbumBacklink": len(label_missing_album_backlink),
        },
        "orphan": orphan[:60],
        "orphanCount": len(orphan),
        "albumBatches": dict(batch),
        "samples": {
            "albumNoTracks": album_no_tracks[:20],
            "albumNoArtist": album_no_artist[:20],
            "trackNoAlbum": track_no_album[:20],
            "trackNoArtist": track_no_artist[:20],
        },
    }
    OUT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")

    lines = [
        "# Audit integrity grafu (22. 12. 2026)", "",
        f"- entity: **{sum(types.values())}** ({', '.join(f'{k} {v}' for k, v in types.most_common())})",
        f"- chybějící cíle vazeb: **{len(missing_refs)}**",
        f"- alba: **{len(albums)}** | bez tracků: **{len(album_no_tracks)}** | bez interpreta: **{len(album_no_artist)}** | bez labelu: **{len(album_no_label)}**",
        f"- alba s duplicitním release ID: **{len(album_dup_release)}** | duplicitní title+artist: **{len(album_dup_title)}**",
        f"- tracky: **{len(tracks)}** | bez alba: **{len(track_no_album)}** | bez interpreta: **{len(track_no_artist)}** | nevalidní slug: **{len(track_bad_slug)}**",
        f"- tracky bez zpětné vazby album↔track: **{len(album_track_missing_backlink)}**",
        f"- interpreti bez zpětné vazby album↔artist: **{len(album_artist_missing_backlink)}**",
        f"- labely bez zpětné vazby album↔label: **{len(album_label_missing_backlink)}**",
        f"- orphan entity: **{len(orphan)}**",
        "",
        "## Alba podle batchů", "",
    ]
    for k, v in batch.most_common():
        lines.append(f"- {k}: {v}")
    lines += ["", "## Duplicitní interpreti podle Discogs ID", ""]
    for k, v in list(report["artists"]["duplicateDiscogsId"].items())[:20]:
        lines.append(f"- {k}: {', '.join(v)}")
    lines += ["", "## Orphan entity (vzorek)", ""]
    for o in orphan[:30]:
        lines.append(f"- {o['type']} — {o['id']} ({o['title']})")
    if missing_refs:
        lines += ["", "## Chybějící cíle vazeb (vzorek)", ""]
        for x in missing_refs[:20]:
            lines.append(f"- {x['entity']} → {x['relation']} → {x['target']}")
    OUT_MD.write_text("\n".join(lines) + "\n")
    print(json.dumps({k: report[k] for k in ("types", "missingRefs", "orphanCount")}, ensure_ascii=False))
    print(json.dumps(report["albums"], ensure_ascii=False))
    print(json.dumps(report["tracks"], ensure_ascii=False))
    print(json.dumps(report["artists"], ensure_ascii=False))
    print(json.dumps(report["labels"], ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
