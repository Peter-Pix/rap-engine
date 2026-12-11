#!/usr/bin/env python3
"""Dedup claim entit — IDENTICKÝ normalizovaný 'what' (hodnota) u stejného interpreta.

Bezpečné: sloučí jen přesné duplikáty (stejný saidBy + stejná normalizovaná hodnota),
NE různé fakty o stejném subjektu. Near-duplikáty (Mike/Majk, čeština/slovenština)
nechává — ty řeší ruční review.

Použití: python3 scripts/dedup-claims.py [--write]
"""
import json, shutil, sys, unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
BACKUP = ROOT / ".backups" / "claims-dedup"
WRITE = "--write" in sys.argv

def norm(s):
    s = unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return "".join(c for c in s if c.isalnum())

def rels(d):
    try:
        return json.loads((ENT / d / "relations.json").read_text())
    except Exception:
        return {}

def richness(d):
    r = rels(d)
    n = sum(len(v) for v in r.values() if isinstance(v, list))
    try:
        m = json.loads((ENT / d / "meta.json").read_text())
        qlen = len(m.get("quote") or "")
        return (n, qlen)
    except Exception:
        return (n, 0)

# group by (saidBy, norm(value))
groups = defaultdict(list)
for d in sorted(ENT.iterdir()):
    if not d.name.startswith("claim_"):
        continue
    r = rels(d.name)
    sb = tuple(r.get("saidBy") or [])
    try:
        m = json.loads((ENT / d / "meta.json").read_text())
        val = norm(m.get("value") or m.get("title") or "")
    except Exception:
        val = ""
    groups[(sb, val)].append(d.name)

pairs = []
for key, g in groups.items():
    if len(g) < 2:
        continue
    g.sort(key=richness, reverse=True)
    keep = g[0]
    for drop in g[1:]:
        pairs.append((keep, drop))

print(f"Duplicitních párů (identický saidBy + normalizovaná hodnota): {len(pairs)}")
if WRITE:
    BACKUP.mkdir(parents=True, exist_ok=True)

dropped = 0
for keep, drop in pairs:
    print(f"  KEEP {keep[:52]:54} DROP {drop[:52]}")
    if WRITE:
        shutil.move(str(ENT / drop), str(BACKUP / drop))
        dropped += 1

print(f"{'ZAPSÁNO' if WRITE else 'DRY'}: {dropped} duplikátů")
