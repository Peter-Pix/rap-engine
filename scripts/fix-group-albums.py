#!/usr/bin/env python3
"""Fáze 3.0.3 — group alba → collective jako primary artist (obousměrně).

Rozhodnutí Petera (a): album.relations.artists = collective_*, členové přes
collective.relations.artists. Zpětná vazba collective.albums obsahuje alba.

Group alba:
- Kontrafakt (5): kf-ako-rolls, e-r-a, bozk-na-rozlucku, navzdy, real-newz
- Supercrooo (1): toxic-funk
- The Mag (1): wrap-slatt-chawo-vs-vladkysyn

Opraví:
1. album.relations.artists → [collective_*]
2. collective.relations.albums → doplnit chybějící alba
3. collective.relations.artists → doplnit členy (The Mag: chawo, vladkysyn)

Použití: python3 scripts/fix-group-albums.py [--write]
"""
import json,os,sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
WRITE="--write" in sys.argv

# collective → { alba: [...], členové: [...] }
GROUP={
 'collective_kontrafakt': {
    'albums':['album_kf-ako-rolls','album_e-r-a','album_bozk-na-rozlucku','album_navzdy','album_real-newz'],
    'members':['artist_ego','artist_rytmus','artist_dj-anys'],
 },
 'collective_supercrooo': {
    'albums':['album_toxic-funk'],
    'members':['artist_hugo-toxxx','artist_james-cole'],
 },
 'collective_the-mag': {
    'albums':['album_wrap-slatt-chawo-vs-vladkysyn'],
    'members':['artist_chawo','artist_vladkysyn'],
 },
}

fixed_alb=0; fixed_coll_alb=0; fixed_coll_mem=0
for cid,cfg in sorted(GROUP.items()):
    # 1) album.relations.artists → [cid]
    for alb in cfg['albums']:
        rp=f"{ENT}/{alb}/relations.json"
        if not os.path.isfile(rp): print(f'  CHYBÍ album: {alb}'); continue
        r=json.load(open(rp,encoding='utf-8'))
        if set(r.get('artists') or [])!={cid}:
            fixed_alb+=1
            if WRITE:
                r['artists']=[cid]
                json.dump(r,open(rp,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(rp,'a').write('\n')
    # 2) collective.relations.albums + artists
    cp=f"{ENT}/{cid}/relations.json"
    if os.path.isfile(cp):
        r=json.load(open(cp,encoding='utf-8'))
        cur_alb=set(r.get('albums') or [])
        want_alb=set(cfg['albums'])
        if cur_alb!=want_alb:
            fixed_coll_alb+=1
            if WRITE: r['albums']=sorted(want_alb)
        cur_mem=set(r.get('artists') or [])
        want_mem=set(cfg['members'])
        if cur_mem!=want_mem:
            fixed_coll_mem+=1
            if WRITE: r['artists']=sorted(want_mem)
        if WRITE:
            json.dump(r,open(cp,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(cp,'a').write('\n')

print(f"{'ZAPSÁNO' if WRITE else 'DRY'}: group alb={fixed_alb}, collective.albums={fixed_coll_alb}, collective.artists={fixed_coll_mem}")
