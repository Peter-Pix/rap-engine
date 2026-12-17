#!/usr/bin/env python3
"""Opraví 16 alb se špatnou cestou /images/alba/ → stáhne Deezer cover do /images/albums/."""
import json, os, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache"
IMGDIR = ROOT / "public" / "images" / "albums"
IMGDIR.mkdir(parents=True, exist_ok=True)
WRITE = "--write" in sys.argv

ent = json.loads((CACHE / "entities.json").read_text())
title_of = {e["id"]: e["title"] for e in ent.values()}

def norm(s):
    s = (s or "").lower().strip()
    s = re.sub(r"[^a-z0-9\s]", "", s)
    return re.sub(r"\s+", " ", s).strip()

def deezer_search(title, artist):
    q = urllib.parse.quote(f"{title} {artist}".strip())
    url = f"https://api.deezer.com/search/album?q={q}&limit=8"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "RKG/1.0"})
        with urllib.request.urlopen(req, timeout=12) as r:
            data = json.load(r)
    except Exception as e:
        print(f"    ! Deezer chyba: {e}")
        return None
    nt = norm(title)
    for a in data.get("data", []):
        rt = norm(a.get("title"))
        ra = norm(a.get("artist", {}).get("name"))
        # title match (obsahuje se) + artist match
        if (nt in rt or rt in nt) and (norm(artist) in ra or ra in norm(artist)):
            return a
    return None

def download(url, dest):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "RKG/1.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            data = r.read()
        dest.write_bytes(data)
        return len(data) > 1000
    except Exception as e:
        print(f"    ! download chyba: {e}")
        return False

targets = []
for d in sorted(ENT.iterdir()):
    if not d.name.startswith("album_"):
        continue
    try:
        m = json.loads((d / "meta.json").read_text())
    except Exception:
        continue
    img = m.get("image") or ""
    if not img.startswith("/images/alba/"):
        continue
    try:
        rel = json.loads((d / "relations.json").read_text())
    except Exception:
        rel = {}
    artist_ids = rel.get("artists") or rel.get("primaryArtist") or []
    artist = title_of.get(artist_ids[0]) if artist_ids else ""
    targets.append((d, m, m.get("title") or "", artist))

print(f"Alb se špatnou cestou: {len(targets)}\n")
fixed = 0
for d, m, title, artist in targets:
    slug = m.get("slug") or d.name.replace("album_", "")
    print(f"🎵 {title}  (artist: {artist or '???'})")
    a = deezer_search(title, artist)
    if not a:
        print("    ✗ Deezer nenalezeno")
        continue
    cover = a.get("cover_xl") or a.get("cover_big")
    if not cover:
        print("    ✗ bez cover URL")
        continue
    print(f"    ✓ {a.get('title')} — {a.get('artist',{}).get('name')}")
    dest = IMGDIR / f"{slug}.jpg"
    if WRITE:
        if dest.exists() or download(cover, dest):
            m["image"] = f"/images/albums/{slug}.jpg"
            (d / "meta.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n")
            print(f"    💾 {m['image']}")
            fixed += 1
        else:
            print("    ✗ download selhal")
    else:
        fixed += 1

print(f"\n{'✅ Opraveno' if WRITE else 'DRY — k opravě'}: {fixed}/{len(targets)}")
