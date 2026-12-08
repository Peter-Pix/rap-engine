#!/usr/bin/env python3
"""Revalidace existing channels.json novou (přísnou) logikou.

Pro každého umělce s official kanálem znovu ověří přes channels.list
(1 unit), jestli handle/country/kategorie sedí. Falešné official → None.

Použití: python3 scripts/revalidate-channels.py [--write]
"""
import json, os, sys, urllib.request, urllib.parse, unicodedata, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, ".data", "youtube-channels.json")
WRITE = "--write" in sys.argv

for line in open(os.path.join(ROOT, ".env.local"), encoding="utf-8"):
    if line.startswith("YOUTUBE_API_KEY="):
        KEY = line.split("=", 1)[1].strip().strip('"').strip("'")

def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()

def handle_matches(handle, name):
    if not handle:
        return False
    h = norm(handle).lstrip("@")
    nm = norm(name).replace(" ", "")
    for bad in (".espanol", ".es", ".com", ".fr", ".de", ".it", ".pt", ".ru", ".pl",
                 "edits", "edit", "fan", "clip", "archive", "shorts", "vlog", "reupload"):
        if bad in h:
            return False
    tokens = re.split(r"[^a-z0-9]+", h)
    tokens = [t for t in tokens if t]
    if nm in tokens:
        return True
    if len(nm) < 5:
        return False
    first = nm.split(" ")[0] if " " in nm else nm
    if len(first) >= 5 and first in tokens:
        return True
    return False

def channel_detail(cid):
    url = "https://www.googleapis.com/youtube/v3/channels?" + urllib.parse.urlencode(
        {"part": "snippet,statistics,topicDetails", "id": cid, "key": KEY})
    try:
        d = json.load(urllib.request.urlopen(url, timeout=20))
        return d.get("items", [None])[0]
    except Exception:
        return None

d = json.load(open(OUT, encoding="utf-8"))
fixed = 0
units = 0

for aid, v in d.items():
    if not v.get("official"):
        continue
    name = v.get("name", "")
    det = channel_detail(v["official"])
    units += 1
    if not det:
        continue
    handle = det["snippet"].get("customUrl", "")
    tc = det.get("topicDetails", {}).get("topicCategories") or []
    country = det.get("snippet", {}).get("country", "")
    rap = any("hip" in c.lower() or "rap" in c.lower() for c in tc)
    ok = handle_matches(handle, name) and (rap or country in ("CZ", "SK"))
    if not ok:
        print(f"  FIX: {name:25s} official={handle} → None (false positive)")
        v["official"] = None
        v["official_subs"] = 0
        v["conf"] = "none"
        fixed += 1

json.dump(d, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"\nRevalidováno: {units} units, {fixed} false positives opraveno")

if WRITE:
    # přepiš meta.json — odeber špatné official, nech jen validní topic
    for aid, v in d.items():
        fp = f"{ENT}/{aid}/meta.json"
        if not os.path.exists(fp):
            continue
        m = json.load(open(fp, encoding="utf-8"))
        changed = False
        if v.get("official") and not m.get("youtubeChannelId"):
            m["youtubeChannelId"] = v["official"]
            m["youtubeUrl"] = f"https://www.youtube.com/channel/{v['official']}"
            changed = True
        if v.get("topic") and not m.get("youtubeTopicChannelId"):
            m["youtubeTopicChannelId"] = v["topic"]
            changed = True
        if changed:
            json.dump(m, open(fp, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
            open(fp, "a").write("\n")
    print("meta.json aktualizováno (jen validní official + topic)")
