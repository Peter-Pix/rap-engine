#!/usr/bin/env python3
"""Fáze 3.0.4 — synchronizace artist.relations.albums dle album.relations.artists.

POZOR: filtr MUSÍ být 'startswith("album")' (bez podtržítka!) — existují
2 alba s pomlčkovým id (album-deti-z-ballerbynu, album-chronicals-of-a-nomad),
která 'startswith("album_")' přehlédne.

Autorita = album.relations.artists (primary, po Fázi 3.0.2/3.0.3).
- Členové collective si group alba PONECHAJÍ v diskografii (a2).
- Feat hosté (už ne primary) → odebrat z diskografie.

Použití: python3 scripts/sync-artist-albums.py [--write]
"""
import json,os,sys,collections
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
WRITE="--write" in sys.argv

# group alba (collective primary) — členové si je ponechají
GROUP_ALB={'album_kf-ako-rolls','album_e-r-a','album_bozk-na-rozlucku','album_navzdy','album_real-newz','album_toxic-funk','album_wrap-slatt-chawo-vs-vladkysyn'}
GROUP_MEMBERS={'artist_ego','artist_rytmus','artist_dj-anys','artist_hugo-toxxx','artist_james-cole','artist_chawo','artist_vladkysyn'}

# album → primary (artist_* i collective_*)
alb2art=collections.defaultdict(set)
for d in os.listdir(ENT):
    if not d.startswith('album'): continue  # BEZ podtržítka!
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
    # členové collective si group alba ponechají
    if a in GROUP_MEMBERS:
        want |= (cur & GROUP_ALB)
    if cur==want: continue
    touched+=1; added+=len(want-cur); removed+=len(cur-want)
    if WRITE:
        r['albums']=sorted(want)
        json.dump(r,open(ap,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(ap,'a').write('\n')

print(f"{'ZAPSÁNO' if WRITE else 'DRY'}: touched {touched}, +{added}, -{removed}")
