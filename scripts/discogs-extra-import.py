#!/usr/bin/env python3
"""Discogs doplňky: featuring kredity, beat role, labely, ediční metadata, durations.

Default DRY-RUN. Zápis: --apply
Report: reports/discogs-extra-import.json + .md
"""
from __future__ import annotations

import argparse
import json
import re
import time
import unicodedata
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
REPORT_JSON = ROOT / "reports" / "discogs-extra-import.json"
REPORT_MD = ROOT / "reports" / "discogs-extra-import.md"
BEAT_ROLES = {"music by", "music by [beat]", "beat", "beats"}


def norm(s: str) -> str:
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()


def compact(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", norm(s))


def clean_name(name: str) -> str:
    return re.sub(r"\s*\(\d+\)\s*$", "", str(name or "")).strip()


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-")[:60]


def load_token() -> str:
    for line in (ROOT / ".env.local").read_text().splitlines():
        if line.startswith("DISCOGS_TOKEN="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("DISCOGS_TOKEN chybí")


def get(url: str, token: str):
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "4rap.cz/1.0 +https://4rap.cz", "Authorization": f"Discogs token={token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return {"__err__": f"HTTP {e.code}: {e.read().decode()[:120]}"}
    except Exception as e:  # noqa: BLE001
        return {"__err__": str(e)}


def parse_positions(value: str) -> list[str]:
    if not value:
        return []
    return [p.strip() for p in re.split(r"[,;]", value) if p.strip()]


def default_relations() -> dict:
    return {
        "albums": [], "artists": [], "genres": [], "influencedBy": [], "labels": [],
        "locations": [], "moods": [], "partOf": [], "related": [], "scenes": [],
        "styles": [], "themes": [], "tracks": [],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--only-existing", action="store_true", help="Jen alba bez importBatch (původní dataset)")
    ap.add_argument("--only-imported", action="store_true", help="Jen alba s importBatch")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--offset", type=int, default=0)
    args = ap.parse_args()
    token = load_token()
    cache = json.loads(CACHE.read_text())

    by_name: dict[str, str] = {}
    entity_titles: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for eid, e in cache.items():
        if e.get("type") not in ("artist", "producer", "collective"):
            continue
        names = [e.get("title")]
        em = e.get("extraMeta") or {}
        names += list(em.get("aliases") or []) + list(em.get("nameVariations") or []) + [em.get("realName"), e.get("realName")]
        for n in names:
            if n:
                by_name.setdefault(compact(clean_name(n)), eid)
                entity_titles[e.get("type")].append((eid, clean_name(n)))

    def resolve(name: str) -> str | None:
        return by_name.get(compact(clean_name(name)))

    def near_matches(name: str) -> list[tuple[str, str]]:
        key = compact(clean_name(name))
        out = []
        def lev(a: str, b: str) -> int:
            if abs(len(a) - len(b)) > 2:
                return 3
            prev = list(range(len(b) + 1))
            for i, ca in enumerate(a, 1):
                cur = [i]
                for j, cb in enumerate(b, 1):
                    cur.append(min(cur[-1] + 1, prev[j] + 1, prev[j - 1] + (ca != cb)))
                prev = cur
            return prev[-1]
        for t in ("artist", "producer", "collective"):
            for eid, title in entity_titles.get(t, []):
                k = compact(title)
                if not k or not key or k == key:
                    continue
                contained = len(key) >= 5 and (key in k or k in key) and abs(len(k) - len(key)) <= 2
                if contained or (len(key) >= 6 and lev(key, k) <= 1):
                    out.append((eid, title))
        return out[:3]

    albums = [
        (eid, (e.get("extraMeta") or {}).get("discogsReleaseId"))
        for eid, e in cache.items()
        if e.get("type") == "album"
        and (e.get("extraMeta") or {}).get("discogsReleaseId")
        and (not args.only_existing or not (e.get("extraMeta") or {}).get("importBatch"))
        and (not args.only_imported or (e.get("extraMeta") or {}).get("importBatch"))
    ]
    albums = sorted(albums)
    albums = albums[args.offset: args.offset + args.limit] if args.limit else albums[args.offset:]

    stats = Counter()
    feature_credits: list[dict] = []
    beat_credits: list[dict] = []
    pending_features: list[dict] = []
    pending_beats: list[dict] = []
    duration_fills: list[dict] = []
    album_patches: list[dict] = []
    label_info: dict[str, dict] = {}
    unresolved: dict[tuple[str, int | str], dict] = {}
    held: list[dict] = []

    def track_match(album_tracks: list[dict], row: dict, index: int) -> dict | None:
        title = norm(clean_name(row.get("title", "")))
        if title:
            for t in album_tracks:
                if norm(t.get("title", "")) == title:
                    return t
            for t in album_tracks:
                nt = norm(t.get("title", ""))
                if nt and (nt.startswith(title) or title.startswith(nt)):
                    return t
        if 0 <= index < len(album_tracks):
            return album_tracks[index]
        return None

    # ── fáze 1: data z releasů ─────────────────────────────────────────────
    for album_id, release_id in albums:
        data = get(f"https://api.discogs.com/releases/{release_id}", token)
        time.sleep(1.05)
        if "__err__" in data:
            held.append({"album": album_id, "reason": data["__err__"]})
            continue
        album = cache[album_id]
        album_tracks = [cache[t] for t in (album.get("outbound") or {}).get("HAS_TRACK", []) if t in cache]
        release_url = f"https://www.discogs.com/release/{release_id}"

        album_patches.append({
            "album": album_id,
            "patch": {
                "discogsMasterId": data.get("master_id") or None,
                "discogsDataQuality": data.get("data_quality"),
                "discogsCountry": data.get("country"),
                "discogsReleased": data.get("released"),
                "discogsFormats": [
                    {"name": f.get("name"), "descriptions": f.get("descriptions") or [], "qty": f.get("qty")}
                    for f in data.get("formats") or []
                ],
                "discogsIdentifiers": [
                    {"type": x.get("type"), "value": x.get("value"), "description": x.get("description")}
                    for x in data.get("identifiers") or []
                ],
                "discogsCompanies": [
                    {"role": x.get("entity_type_name"), "name": x.get("name")} for x in data.get("companies") or []
                ],
                "discogsLabels": [
                    {"name": clean_name(l.get("name", "")), "id": l.get("id"), "catno": l.get("catno")}
                    for l in data.get("labels") or []
                ],
            },
        })

        for l in data.get("labels") or []:
            name = clean_name(l.get("name", ""))
            if not name or name.lower().startswith("not on label") or not l.get("id"):
                continue
            key = compact(name)
            rec = label_info.setdefault(key, {"name": name, "ids": set(), "catnos": set()})
            rec["ids"].add(l["id"])
            if l.get("catno") and l["catno"].lower() != "none":
                rec["catnos"].add(l["catno"])

        rows = [t for t in data.get("tracklist", []) if t.get("type_") == "track"]
        for i, row in enumerate(rows):
            t = track_match(album_tracks, row, i)
            if not t:
                stats["track_unmatched"] += 1
                continue
            dur = (row.get("duration") or "").strip()
            if dur and not ((t.get("extraMeta") or {}).get("duration")):
                duration_fills.append({"track": t["id"], "duration": dur, "album": album_id})
            for a in row.get("extraartists") or []:
                role = str(a.get("role", "")).strip().lower()
                name = clean_name(a.get("anv") or a.get("name", ""))
                if not name:
                    continue
                if "featuring" in role:
                    pid = resolve(name)
                    if pid:
                        feature_credits.append({"track": t["id"], "album": album_id, "name": name, "id": pid})
                    else:
                        pending_features.append({"track": t["id"], "album": album_id, "name": name, "discogs_id": a.get("id")})
                        k = ("artist", a.get("id") or compact(name))
                        unresolved.setdefault(k, {"name": name, "discogs_id": a.get("id"), "kind": "artist", "example": album_id})
                elif role in BEAT_ROLES or role.startswith("music by"):
                    pid = resolve(name)
                    if pid:
                        beat_credits.append({"track": t["id"], "album": album_id, "name": name, "id": pid, "role": a.get("role")})
                    else:
                        pending_beats.append({"track": t["id"], "album": album_id, "name": name, "discogs_id": a.get("id"), "role": a.get("role")})
                        k = ("producer", a.get("id") or compact(name))
                        unresolved.setdefault(k, {"name": name, "discogs_id": a.get("id"), "kind": "producer", "example": album_id})

        # album-level beat credits
        for a in data.get("extraartists") or []:
            role = str(a.get("role", "")).strip().lower()
            if role not in BEAT_ROLES and not role.startswith("music by"):
                continue
            name = clean_name(a.get("anv") or a.get("name", ""))
            if not name:
                continue
            positions = parse_positions(a.get("tracks", ""))
            targets: list[dict] = []
            if positions:
                for p in positions:
                    if p.isdigit():
                        idx = int(p) - 1
                        if 0 <= idx < len(album_tracks):
                            targets.append(album_tracks[idx])
                    else:
                        for t in album_tracks:
                            if norm(t.get("title", "")).startswith(norm(p)):
                                targets.append(t)
                                break
            else:
                targets = album_tracks
            pid = resolve(name)
            if pid:
                for t in targets:
                    beat_credits.append({"track": t["id"], "album": album_id, "name": name, "id": pid, "role": a.get("role")})
            else:
                for t in targets:
                    pending_beats.append({"track": t["id"], "album": album_id, "name": name, "discogs_id": a.get("id"), "role": a.get("role")})
                k = ("producer", a.get("id") or compact(name))
                unresolved.setdefault(k, {"name": name, "discogs_id": a.get("id"), "kind": "producer", "example": album_id})

    # ── fáze 2: registrace chybějících interpretů/producentů ───────────────
    new_entities: dict[str, dict] = {}
    registered = 0
    for key, entry in list(unresolved.items()):
        name, did, kind = entry["name"], entry.get("discogs_id"), entry["kind"]
        if not did:
            held.append({**entry, "reason": "bez Discogs ID"})
            continue
        near = near_matches(name)
        if near:
            held.append({**entry, "reason": f"blízká shoda: {near}"})
            continue
        profile = get(f"https://api.discogs.com/artists/{did}", token)
        time.sleep(1.05)
        if "__err__" in profile:
            held.append({**entry, "reason": profile["__err__"]})
            continue
        display = clean_name(profile.get("name") or name)
        found = None
        for n in [display, profile.get("realname")] + [x.get("name") for x in profile.get("aliases") or []]:
            if n:
                found = by_name.get(compact(clean_name(n)))
                if found:
                    break
        if found:
            by_name[compact(name)] = found
            registered += 1
            continue
        slug = f"{kind}_{slugify(display)}"
        if (ENT / slug).exists():
            by_name[compact(name)] = slug
            continue
        new_entities[slug] = {
            "id": slug,
            "type": kind,
            "title": display,
            "slug": slugify(display),
            "description": f"{display} — {'interpret' if kind == 'artist' else 'producent'}; kredit doložen na Discogs.",
            "publishedAt": "2026-12-21",
            "discogsId": did,
            "discogsUrl": f"https://www.discogs.com/artist/{did}",
            "sourceUrls": [f"https://www.discogs.com/artist/{did}"],
            "verification": "partial",
            "extraMeta": {
                "aliases": [x.get("name") for x in profile.get("aliases") or [] if x.get("name")],
                "nameVariations": profile.get("namevariations") or [],
                "groups": [x.get("name") for x in profile.get("groups") or [] if x.get("name")],
                "realName": profile.get("realname"),
            },
        }
        by_name[compact(display)] = slug
        by_name[compact(name)] = slug
        for a in profile.get("aliases") or []:
            if a.get("name"):
                by_name[compact(clean_name(a["name"]))] = slug

    # přemapovat pending kredity na nově registrované entity
    for c in pending_features:
        pid = resolve(c["name"])
        if pid:
            feature_credits.append({"track": c["track"], "album": c["album"], "name": c["name"], "id": pid})
    for c in pending_beats:
        pid = resolve(c["name"])
        if pid:
            beat_credits.append({"track": c["track"], "album": c["album"], "name": c["name"], "id": pid, "role": c.get("role")})

    # ── fáze 3: zápis ───────────────────────────────────────────────────────
    if args.apply:
        # nové entity
        for slug, rec in new_entities.items():
            d = ENT / slug
            if d.exists():
                continue
            d.mkdir(parents=True)
            (d / "meta.json").write_text(json.dumps(rec, ensure_ascii=False, indent=2) + "\n")
            (d / "relations.json").write_text(json.dumps(default_relations(), ensure_ascii=False, indent=2) + "\n")
            prof = " ".join(str((rec.get("extraMeta") or {}).get("realName") or "").split())[:200]
            body = f"## O {'interpretovi' if rec['type']=='artist' else 'producentovi'}\n\n{rec['description']}\n"
            if prof:
                body += f"\n{prof}\n"
            body += f"\n## Zdroje\n\n- [Discogs]({rec['discogsUrl']})\n"
            (d / "entity.mdx").write_text(body)

        # featuring vazby
        done = set()
        for c in feature_credits:
            if (c["track"], c["id"]) in done:
                continue
            done.add((c["track"], c["id"]))
            p = ENT / c["track"] / "relations.json"
            if not p.exists():
                continue
            rel = json.loads(p.read_text())
            arr = rel.setdefault("featuring", [])
            if c["id"] not in arr:
                arr.append(c["id"])
                p.write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
        # beat vazby
        doneb = set()
        for c in beat_credits:
            if (c["track"], c["id"]) in doneb:
                continue
            doneb.add((c["track"], c["id"]))
            p = ENT / c["track"] / "relations.json"
            if not p.exists():
                continue
            rel = json.loads(p.read_text())
            arr = rel.setdefault("producers", [])
            if c["id"] not in arr:
                arr.append(c["id"])
                p.write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
        # durations
        for f in duration_fills:
            p = ENT / f["track"] / "meta.json"
            if not p.exists():
                continue
            m = json.loads(p.read_text())
            em = m.setdefault("extraMeta", {})
            if not em.get("duration"):
                em["duration"] = f["duration"]
                p.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
        # album metadata
        for u in album_patches:
            p = ENT / u["album"] / "meta.json"
            if not p.exists():
                continue
            m = json.loads(p.read_text())
            em = m.setdefault("extraMeta", {})
            em.update(u["patch"])
            p.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
        # labely
        label_entities = {eid: e for eid, e in cache.items() if e.get("type") == "label"}
        label_updates = []
        for key, info in label_info.items():
            hit = next((eid for eid, e in label_entities.items() if compact(e.get("title", "")) == key), None)
            if not hit:
                for eid, e in label_entities.items():
                    k = compact(e.get("title", ""))
                    if k and key and (key.startswith(k) or k.startswith(key)):
                        hit = eid
                        break
            ids = sorted(info["ids"])
            catnos = sorted(info["catnos"])
            if hit:
                p = ENT / hit / "meta.json"
                m = json.loads(p.read_text())
                m.setdefault("discogsId", ids[0])
                m.setdefault("discogsUrl", f"https://www.discogs.com/label/{ids[0]}")
                m["catalogNumbers"] = sorted(set((m.get("catalogNumbers") or []) + catnos))
                su = m.get("sourceUrls") or []
                if isinstance(su, list):
                    u = f"https://www.discogs.com/label/{ids[0]}"
                    if u not in su:
                        su.append(u)
                    m["sourceUrls"] = su
                p.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
                label_updates.append({"label": hit, "name": info["name"], "ids": ids, "catnos": catnos, "existing": True})
            else:
                slug = f"label_{slugify(info['name'])}"
                d = ENT / slug
                if d.exists():
                    continue
                d.mkdir(parents=True)
                rec = {
                    "id": slug,
                    "type": "label",
                    "title": info["name"],
                    "slug": slugify(info["name"]),
                    "description": f"{info['name']} — vydavatelství; doloženo na Discogs.",
                    "publishedAt": "2026-12-21",
                    "discogsId": ids[0],
                    "discogsUrl": f"https://www.discogs.com/label/{ids[0]}",
                    "catalogNumbers": catnos,
                    "sourceUrls": [f"https://www.discogs.com/label/{ids[0]}"],
                    "verification": "partial",
                }
                (d / "meta.json").write_text(json.dumps(rec, ensure_ascii=False, indent=2) + "\n")
                (d / "relations.json").write_text(json.dumps(default_relations(), ensure_ascii=False, indent=2) + "\n")
                (d / "entity.mdx").write_text(f"## O labelu\n\n{rec['description']}\n\n## Zdroje\n\n- [Discogs]({rec['discogsUrl']})\n")
                label_updates.append({"label": slug, "name": info["name"], "ids": ids, "catnos": catnos, "existing": False})

    report = {
        "mode": "apply" if args.apply else "dry-run",
        "albums": len(albums),
        "feature_credits": len(feature_credits),
        "beat_credits": len(beat_credits),
        "duration_fills": len(duration_fills),
        "unresolved": len(unresolved),
        "new_entities": sorted(new_entities),
        "new_artists": sorted(k for k, v in new_entities.items() if v["type"] == "artist"),
        "new_producers": sorted(k for k, v in new_entities.items() if v["type"] == "producer"),
        "held": held,
        "feature_tracks": sorted({c["track"] for c in feature_credits}),
        "beat_tracks": sorted({c["track"] for c in beat_credits}),
        "duration_tracks": sorted({c["track"] for c in duration_fills}),
        "album_patches": album_patches,
        "labels": [{"key": k, **v, "ids": sorted(v["ids"]), "catnos": sorted(v["catnos"])} for k, v in label_info.items()],
    }
    REPORT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({k: report[k] for k in ("mode", "albums", "feature_credits", "beat_credits", "duration_fills", "unresolved")}, ensure_ascii=False))
    print("nové entity:", len(new_entities), "| held:", len(held), "| labely:", len(label_info))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
