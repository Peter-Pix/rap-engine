#!/usr/bin/env python3
"""Prohledá YouTube interview pro interprety BEZ rozhovoru, hlásí krátké (<1h)."""
import subprocess, sys, json, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache"

# (artist_title, query) — kandidáti BEZ rozhovoru (výraznější jména)
CANDS = [
    ("Ben Cristovao", "Ben Cristovao rozhovor podcast"),
    ("Dollar Prync", "Dollar Prync rozhovor podcast"),
    ("Dušan Vlk", "Dušan Vlk rozhovor podcast"),
    ("Gleb", "Gleb rapper rozhovor podcast"),
    ("Dame", "Dame DMS rozhovor podcast"),
    ("David Beng Rostaš", "David Beng Rostaš rozhovor"),
    ("Tisci", "Tisci rapper rozhovor podcast"),
    ("Leryk", "Leryk producent rozhovor podcast"),
    ("Ego", "Ego rapper rozhovor podcast"),
    ("DeSade", "DeSade rapper rozhovor"),
    ("Dušan Vlk", "Dušan Vlk Dušan Vlk podcast"),
    ("Berlin Manson", "Berlin Manson rozhovor podcast"),
    ("AstralKid22", "AstralKid22 rozhovor podcast"),
]

def search(query, limit=5):
    cmd = ["yt-dlp", f"ytsearch{limit}:{query}",
           "--print", "%(id)s\t%(title)s\t%(channel)s\t%(duration)s\t%(upload_date)s",
           "--skip-download", "--no-warnings", "--no-playlist", "--no-progress"]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    except Exception:
        return []
    res = []
    for ln in out.stdout.strip().split("\n"):
        p = ln.split("\t")
        if len(p) < 5: continue
        vid, title, ch, dur, date = p[0], p[1], p[2], p[3], p[4]
        try: dur_s = int(dur) if dur not in ("NA","") else 0
        except: dur_s = 0
        res.append((vid, title, ch, dur_s, date))
    return res

for artist, q in CANDS:
    items = search(q)
    short = [i for i in items if 600 <= i[3] <= 3600]  # 10min–1h
    print(f"\n🎤 {artist}  (query: {q[:40]})")
    if not items:
        print("   — nic nenalezeno")
        continue
    for vid, title, ch, dur, date in items:
        tag = "SHORT✅" if 600 <= dur <= 3600 else ("LONG " if dur > 3600 else "clip ")
        print(f"   {tag} {dur//60}m  {ch[:20]:20}  {title[:55]}")
        if date: pass
