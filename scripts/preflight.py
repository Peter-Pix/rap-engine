#!/usr/bin/env python3
"""Read-only triage for rap-engine. Python 3.10+. Never approves or modifies data.
Run: python3 rap_preflight.py /path/to/rap-engine > review.json
0 = no findings in implemented rules, 1 = review, 2 = incomplete scan / invalid input.
Keep the report private. This is not a publication gate.
"""
import argparse, collections, json, pathlib, re, sys

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", nargs="?", default=".", type=pathlib.Path)
    base = parser.parse_args().repo / "content" / "entities"
    if not base.is_dir():
        parser.error("Missing content/entities")
    found, ids, records = [], set(), {}
    def flag(rule, entity, **detail):
        found.append(dict(rule=rule, entity=entity, **detail))
    def read(d, file, required=False):
        f = d / file
        if not required and not f.exists():
            return {}
        try:
            if f.is_symlink():
                raise ValueError()
            value = f.read_text(encoding="utf-8")
            if file.endswith(".mdx"):
                return value
            value = json.loads(value)
            if not isinstance(value, dict):
                raise ValueError()
            return value
        except (ValueError, OSError):
            flag("INPUT_ERROR", d.name, file=file)
            return "" if file.endswith(".mdx") else {}
    for d in sorted(base.iterdir()):
        if d.name.startswith((".", "deprecated-")) or not d.is_dir():
            continue
        if d.is_symlink():
            flag("INPUT_ERROR", d.name, file="directory")
            continue
        m = read(d, "meta.json", True)
        if m.get("status") == "deprecated":
            continue
        if m.get("id") != d.name or not isinstance(m.get("type"), str):
            flag("INPUT_ERROR", d.name, file="meta.json")
            continue
        ids.add(d.name)
        records[d.name] = (m, read(d, "relations.json", True))
    if not records:
        flag("INPUT_ERROR", "catalog", file="no active records")
    id_map = collections.defaultdict(list)
    for k, (m, r) in records.items():
        d = base / k
        extra = m.get("extraMeta") if isinstance(m.get("extraMeta"), dict) else {}
        for role, targets in r.items():
            if not isinstance(targets, list) or not all(isinstance(t, str) for t in targets):
                flag("CHECK_RELATION_FORMAT", k, role=role)
                continue
            for t, n in collections.Counter(targets).items():
                if n > 1:
                    flag("DUPLICATE_EDGE", k, role=role, target=t)
                if t not in ids:
                    flag("CHECK_TARGET_OR_ALIAS", k, role=role, target=t)
        if m["type"] == "claim":
            if m.get("status") != "approved" or not r.get("sourcedFrom"):
                flag("CLAIM_REVIEW", k)
            if not isinstance(m.get("timestamp"), (float, int)) or not m.get("speakerEvidence"):
                flag("CHECK_SPEAKER_AND_TIME", k)
        if m["type"] == "artist" and not any(m.get(x) for x in ("deezerId","mbid")):
            flag("OUTSIDE_RELEASE_SCAN", k)
        if m["type"] not in ("album", "track"):
            continue
        for field in ("deezerId", "discogsReleaseId", "upc", "isrc"):
            v = m.get(field) or extra.get(field)
            if v and not (field == "discogsReleaseId" and m["type"] == "track"):
                id_map[m["type"], field, str(v).strip().upper()].append(k)
        if m["type"] != "album":
            continue
        mdx = read(d, "entity.mdx", True)
        tr = read(d,"tracks.json")
        rejected = read(d,"tracks.rejected.json")
        upc = str(rejected.get("upc") or "").strip()
        if len(upc) >= 8 and upc.isdigit() and upc in mdx:
            flag("REJECTED_UPC_IN_MDX", k)
        urls = json.dumps([m.get("sourceUrls"), extra.get("sourceUrls")])
        discogs = set(re.findall(r'discogs\.com/release/(\d+)', urls))
        ext = extra.get("discogsReleaseId") or m.get("discogsReleaseId")
        if ext and discogs and str(ext) not in discogs:
            flag("DISCOGS_SOURCE_MISMATCH", k)
        counts = {}
        if isinstance(tr.get("tracks"), list):
            counts["tracklist"] = len(tr["tracks"])
        if isinstance(r.get("tracks"), list) and r["tracks"]:
            counts["edges"] = len(r["tracks"])
        for src, obj in (("meta",m),("extra",extra),("source",tr)):
            for field in ("trackCount","total_tracks"):
                if isinstance(obj.get(field), int):
                    counts[src+"."+field] = obj[field]
        for j, v in enumerate(re.findall(r'(?:počet skladeb\s*:\s*|obsahuje\s+(?:celkem\s+)?|celkem\s+)(\d+)\b',mdx.replace("*",""),re.I)):
            counts["mdx."+str(j)] = int(v)
        if len(set(counts.values())) > 1:
            flag("CHECK_EDITION_COUNTS", k, counts=counts)
        if isinstance(r.get("tracks"), list):
            for t in r["tracks"]:
                if not isinstance(t,str) or t not in records:
                    continue
                back = records[t][1].get("belongsToAlbum")
                if not isinstance(back,list) or k not in back:
                    flag("CHECK_ALBUM_BACKLINK", k, target=t)
    for (_,field,_), keys in id_map.items():
        if len(keys) > 1:
            flag("CHECK_SHARED_EXTERNAL_ID", keys[0], field=field, related=keys[1:])
    counts = collections.Counter(x["rule"] for x in found)
    print(json.dumps({"scope":"triage_only","records":len(records),"counts":counts,
                      "findings":found},ensure_ascii=False,indent=2))
    return 2 if counts["INPUT_ERROR"] else int(bool(found))

if __name__ == "__main__":
    sys.exit(main())
