#!/usr/bin/env python3
"""Oprava integrity grafu: merge duplicit, obousměrné vazby, identitní fixy.

Default DRY-RUN? Zde rovnou --apply vždy; zálohy do .backups/graph-integrity-fix-20261222/
Report: reports/graph-integrity-fix.json + .md
"""
from __future__ import annotations

import json
import re
import shutil
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache" / "entities.json"
AUDIT = ROOT / "reports" / "graph-integrity-audit.json"
BACKUP = ROOT / ".backups" / "graph-integrity-fix-20261222"
OUT_JSON = ROOT / "reports" / "graph-integrity-fix.json"
OUT_MD = ROOT / "reports" / "graph-integrity-fix.md"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def rel(eid: str) -> dict:
    p = ENT / eid / "relations.json"
    return json.loads(p.read_text()) if p.exists() else {}


def meta(eid: str) -> dict:
    p = ENT / eid / "meta.json"
    return json.loads(p.read_text()) if p.exists() else {}


def save_rel(eid: str, r: dict) -> None:
    (ENT / eid / "relations.json").write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")


def save_meta(eid: str, m: dict) -> None:
    (ENT / eid / "meta.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")


def backup(eid: str) -> None:
    d = ENT / eid
    if d.exists():
        shutil.copytree(d, BACKUP / eid, dirs_exist_ok=True)


def replace_refs(old: str, new: str) -> int:
    n = 0
    for d in ENT.iterdir():
        rp = d / "relations.json"
        if not rp.exists():
            continue
        r = json.loads(rp.read_text())
        changed = False
        for k, vals in list(r.items()):
            if not isinstance(vals, list):
                continue
            vals2 = []
            for v in vals:
                if v == old:
                    v = new
                    changed = True
                if v not in vals2:
                    vals2.append(v)
            r[k] = vals2
        if changed:
            rp.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")
            n += 1
    return n


def main() -> int:
    BACKUP.mkdir(parents=True, exist_ok=True)
    cache = json.loads(CACHE.read_text())
    audit = json.loads(AUDIT.read_text())
    actions = {"artistMerges": [], "albumMerges": [], "refsUpdated": 0, "backlinks": Counter(), "labelLinks": []}

    # ── 1. identitní opravy (Discogs ID) ───────────────────────────────────
    identity_fix = {
        "artist_haha-crew": {"discogsId": 4145910, "discogsUrl": "https://www.discogs.com/artist/4145910"},
        "artist_tkx": {"discogsId": 2470997, "discogsUrl": "https://www.discogs.com/artist/2470997"},
        "artist_kamil-hoffmann": {"discogsId": 7135880, "discogsUrl": "https://www.discogs.com/artist/7135880"},
    }
    for eid, patch in identity_fix.items():
        m = meta(eid)
        if not m:
            continue
        backup(eid)
        m.update(patch)
        save_meta(eid, m)

    # ── 2. merge duplicitních interpretů ─────────────────────────────────
    artist_merges = {
        "artist_fatte": ("artist_dj-fatte", "Fatte"),
        "artist_modr-hory": ("artist_modre-hory", "Modr Hory"),
        "artist_nicholas-nais": ("artist_nicholas-naison", "Nicholas Nais"),
        "artist_regie-257": ("artist_regie", "Regie 257"),
        "artist_koukr": ("artist_kamil-hoffmann", "Koukr"),
        "artist_mike-roft": ("artist_indigo", "Mike Roft"),
    }
    for loser, (winner, alias) in artist_merges.items():
        if not (ENT / loser).exists() or not (ENT / winner).exists():
            continue
        backup(loser)
        lm, wm = meta(loser), meta(winner)
        lr, wr = rel(loser), rel(winner)
        # sloučit relations
        for k, vals in lr.items():
            if not isinstance(vals, list):
                continue
            arr = wr.setdefault(k, [])
            for v in vals:
                if v != loser and v not in arr:
                    arr.append(v)
        # meta
        wem = wm.setdefault("extraMeta", {})
        aliases = set(wem.get("aliases") or [])
        aliases.add(alias)
        for a in (lm.get("extraMeta") or {}).get("aliases") or []:
            aliases.add(a)
        wem["aliases"] = sorted(a for a in aliases if a)
        if not (wm.get("realName") or wem.get("realName")) and (lm.get("realName") or (lm.get("extraMeta") or {}).get("realName")):
            wm["realName"] = lm.get("realName") or (lm.get("extraMeta") or {}).get("realName")
        su = wm.get("sourceUrls") or []
        if isinstance(su, list):
            for u in lm.get("sourceUrls") or []:
                if isinstance(u, str) and u not in su:
                    su.append(u)
            wm["sourceUrls"] = su
        save_meta(winner, wm)
        save_rel(winner, wr)
        actions["artistMerges"].append({"from": loser, "to": winner, "alias": alias})
        actions["refsUpdated"] += replace_refs(loser, winner)
        shutil.rmtree(ENT / loser)

    # ── 3. merge duplicitních alb (import vs existující) ─────────────────
    pairs = audit["albums"]["duplicateTitleArtist"]
    for key, ids in pairs.items():
        existing = [x for x in ids if not ((meta(x).get("extraMeta") or {}).get("importBatch"))]
        imported = [x for x in ids if ((meta(x).get("extraMeta") or {}).get("importBatch"))]
        if not existing or not imported:
            continue
        canonical = existing[0]
        for dup in imported:
            if not (ENT / dup).exists() or not (ENT / canonical).exists():
                continue
            backup(dup)
            cm, dm = meta(canonical), meta(dup)
            cr, dr = rel(canonical), rel(dup)
            cem = cm.setdefault("extraMeta", {})
            rid = (dm.get("extraMeta") or {}).get("discogsReleaseId")
            if rid:
                if not cem.get("discogsReleaseId"):
                    cem["discogsReleaseId"] = rid
                else:
                    alts = set(cem.get("alternateReleaseIds") or [])
                    alts.add(rid)
                    cem["alternateReleaseIds"] = sorted(alts)
            if (dm.get("extraMeta") or {}).get("importBatch"):
                cem["discographyImport"] = (dm.get("extraMeta") or {}).get("importBatch")
            for k in ("discogsDataQuality", "discogsCountry", "discogsFormats"):
                if not cem.get(k) and (dm.get("extraMeta") or {}).get(k):
                    cem[k] = dm["extraMeta"][k]
            # sloučit vazby kromě tracků (tracky zůstávají kanonické)
            for k, vals in dr.items():
                if k == "tracks" or not isinstance(vals, list):
                    continue
                arr = cr.setdefault(k, [])
                for v in vals:
                    if v != dup and v not in arr:
                        arr.append(v)
            save_meta(canonical, cm)
            save_rel(canonical, cr)
            # smazat tracky duplicitního alba
            for tid in dr.get("tracks") or []:
                if (ENT / tid).exists():
                    backup(tid)
                    shutil.rmtree(ENT / tid)
            actions["albumMerges"].append({"from": dup, "to": canonical, "releaseId": rid})
            actions["refsUpdated"] += replace_refs(dup, canonical)
            shutil.rmtree(ENT / dup)

    # ── 4. doplnění labelů u alb, kde máme discogsLabels ──────────────────
    labels_by_name = {norm(meta(eid).get("title", "")): eid for eid in cache if (ENT / eid / "meta.json").exists() and meta(eid).get("type") == "label"}
    for eid in list(ENT.iterdir()):
        if not (eid / "meta.json").exists():
            continue
        m = meta(eid.name)
        if m.get("type") != "album":
            continue
        r = rel(eid.name)
        if r.get("labels"):
            continue
        for l in (m.get("extraMeta") or {}).get("discogsLabels") or []:
            nm = l.get("name") or ""
            if not nm or nm.lower().startswith("not on label"):
                continue
            lid = labels_by_name.get(norm(nm))
            if lid:
                arr = r.setdefault("labels", [])
                if lid not in arr:
                    arr.append(lid)
                    actions["labelLinks"].append({"album": eid.name, "label": lid})
        if r.get("labels"):
            save_rel(eid.name, r)

    # ── 5. obousměrné vazby ───────────────────────────────────────────────
    # album ↔ artist, album ↔ label, album ↔ track
    for aid in [x.name for x in ENT.iterdir() if (x / "meta.json").exists() and meta(x.name).get("type") == "album"]:
        ar = rel(aid)
        for art in ar.get("artists") or []:
            rp = ENT / art / "relations.json"
            if rp.exists():
                r = json.loads(rp.read_text())
                arr = r.setdefault("albums", [])
                if aid not in arr:
                    arr.append(aid); rp.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n"); actions["backlinks"]["artistAlbums"] += 1
        for lid in ar.get("labels") or []:
            rp = ENT / lid / "relations.json"
            if rp.exists():
                r = json.loads(rp.read_text())
                arr = r.setdefault("albums", [])
                if aid not in arr:
                    arr.append(aid); rp.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n"); actions["backlinks"]["labelAlbums"] += 1
        for tid in ar.get("tracks") or []:
            rp = ENT / tid / "relations.json"
            if rp.exists():
                r = json.loads(rp.read_text())
                arr = r.setdefault("belongsToAlbum", [])
                if aid not in arr:
                    arr.append(aid); rp.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n"); actions["backlinks"]["trackAlbums"] += 1
    # artist.albums → album.artists
    for art in [x.name for x in ENT.iterdir() if (x / "meta.json").exists() and meta(x.name).get("type") == "artist"]:
        r = rel(art)
        for aid in r.get("albums") or []:
            rp = ENT / aid / "relations.json"
            if not rp.exists():
                continue
            ar = json.loads(rp.read_text())
            arr = ar.setdefault("artists", [])
            if art not in arr:
                arr.append(art); rp.write_text(json.dumps(ar, ensure_ascii=False, indent=2) + "\n"); actions["backlinks"]["albumArtists"] += 1
    # label.albums → album.labels
    for lid in [x.name for x in ENT.iterdir() if (x / "meta.json").exists() and meta(x.name).get("type") == "label"]:
        r = rel(lid)
        for aid in r.get("albums") or []:
            rp = ENT / aid / "relations.json"
            if not rp.exists():
                continue
            ar = json.loads(rp.read_text())
            arr = ar.setdefault("labels", [])
            if lid not in arr:
                arr.append(lid); rp.write_text(json.dumps(ar, ensure_ascii=False, indent=2) + "\n"); actions["backlinks"]["albumLabels"] += 1

    report = {
        "artistMerges": actions["artistMerges"],
        "albumMerges": actions["albumMerges"],
        "refsUpdated": actions["refsUpdated"],
        "backlinks": dict(actions["backlinks"]),
        "labelLinks": actions["labelLinks"],
        "identityFixes": identity_fix,
    }
    OUT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    lines = ["# Oprava integrity grafu (22. 12. 2026)", ""]
    lines.append(f"- sloučených interpretů: **{len(actions['artistMerges'])}**")
    lines.append(f"- sloučených alb: **{len(actions['albumMerges'])}**")
    lines.append(f"- aktualizovaných referencí: **{actions['refsUpdated']}**")
    lines.append(f"- doplněných protivazeb: **{sum(actions['backlinks'].values())}**")
    lines.append(f"- dotažených labelů k albům: **{len(actions['labelLinks'])}**")
    lines += ["", "## Sloučení interpretů", ""]
    for x in actions["artistMerges"]:
        lines.append(f"- {x['from']} → {x['to']} (alias {x['alias']})")
    lines += ["", "## Sloučení alb", ""]
    for x in actions["albumMerges"]:
        lines.append(f"- {x['from']} → {x['to']} (release {x['releaseId']})")
    lines += ["", "## Protivazby", ""]
    for k, v in actions["backlinks"].items():
        lines.append(f"- {k}: {v}")
    OUT_MD.write_text("\n".join(lines) + "\n")
    print(json.dumps(report, ensure_ascii=False)[:800])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
