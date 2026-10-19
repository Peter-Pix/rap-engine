#!/usr/bin/env python3
"""Zápis ověřených YouTube kanálů do meta.json (idempotentní, --write).

Zdroj pravdy: .data/yt-from-content-matches.json (kanály nalezené v obsahu
projektu a ověřené přes channels.list — title musí odpovídat jménu umělce).
  - kanál s "- Topic" → youtubeTopicChannelId/Url/Subs
  - oficiální kanál (ne Topic) → youtubeChannelId/Url/Subs
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT = os.path.join(ROOT, "content", "entities")
SRC = os.path.join(ROOT, ".data", "yt-from-content-matches.json")
WRITE = "--write" in sys.argv

matches = json.load(open(SRC, encoding="utf-8"))
changed = []
for aid, ch in sorted(matches.items()):
    fp = os.path.join(ENT, aid, "meta.json")
    if not os.path.exists(fp):
        print("SKIP (chybí)", aid); continue
    m = json.load(open(fp, encoding="utf-8"))
    cid = ch["id"]
    url = f"https://www.youtube.com/channel/{cid}"
    subs = int(ch.get("subs") or 0)
    is_topic = ch["title"].strip().endswith("- Topic")
    updates = {}
    if is_topic:
        if m.get("youtubeTopicChannelId") != cid:
            updates.update(youtubeTopicChannelId=cid, youtubeTopicUrl=url, youtubeTopicSubs=subs)
    else:
        if m.get("youtubeChannelId") != cid:
            updates.update(youtubeChannelId=cid, youtubeUrl=url, youtubeSubs=subs)
    if not updates:
        continue
    changed.append((aid, ch["title"], updates))
    if WRITE:
        m.update(updates)
        json.dump(m, open(fp, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        open(fp, "a").write("\n")

print(f"{'ZAPSÁNO' if WRITE else 'DRY-RUN'}: {len(changed)} změn")
for aid, title, up in changed:
    print(" ", aid, "→", title, list(up))
