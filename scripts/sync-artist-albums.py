#!/usr/bin/env python3
"""Fáze 3.0.2b — synchronizace artist.relations.albums dle album.relations.artists.

Po vyčištění album.relations.artists (primary-only) doplň zpětnou vazbu:
artist.relations.albums musí obsahovat přesně alba, kde je artist primary.

Autorita = album.relations.artists (primary).

Použití: python3 scripts/sync-artist-albums.py [--write]
"""
import json,os,sys,collections
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
WRITE="--write" in sys.argv

# album → primary artists
alb2art=collections.defaultdict(set)
for d in os.listdir(ENT):
    if not d.startswith('album_'): continue
    try: r=json.load(open(f"{ENT}/{d}/relations.json",encoding='utf-8'))
    except: continue
    for a in (r.get('artists') or []):
        if a.startswith('artist_'): alb2art[a].add(d)

added=0; removed=0; touched=0
for a in sorted(os.listdir(ENT)):
    if not a.startswith('artist_'): continue
    ap=f"{ENT}/{a}/relations.json"
    if not os.path.isfile(ap): continue
    r=json.load(open(ap,encoding='utf-8'))
    cur=set(r.get('albums') or [])
    want=alb2art.get(a,set())
    if cur==want: continue
    touched+=1; added+=len(want-cur); removed+=len(cur-want)
    if WRITE:
        r['albums']=sorted(want)
        json.dump(r,open(ap,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(ap,'a').write('\n')

print(f"{'ZAPSÁNO' if WRITE else 'DRY'}: touched {touched} umělců, +{added} alb, -{removed} alb")
