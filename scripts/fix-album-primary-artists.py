#!/usr/bin/env python3
"""Fáze 3.0.2 — album.relations.artists = primary-only.

Rozhodnutí Petera (a): album.relations.artists = primary artist alba.
Feat hosté odebrat (redundantní s track-level featuring).

Autorita pro primary (v pořadí priority):
1. meta.description „od X" / „album X" → X je primary (přes title match)
2. track primaryArtist (majoritní)

CREW výjimky (explicitní kolaborace, ponechat multi-artist):
- album_tmvcjn (Robin Zoot × DJ Rusty)
- album_maniak-vs-gey (Maniak × MC Gey)
- album_akta-x (crew Ty Nikdy)

Použití: python3 scripts/fix-album-primary-artists.py [--write]
"""
import json,os,sys,collections,re
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
WRITE="--write" in sys.argv
CREW={'album_tmvcjn','album_maniak-vs-gey','album_akta-x'}

# map slug → id pro title match (desc "od X" → najdi artist id)
def slug_of(aid):
    try: return json.load(open(f"{ENT}/{aid}/meta.json",encoding='utf-8')).get('slug','')
    except: return ''
artists_by_slug={}
for d in os.listdir(ENT):
    if d.startswith('artist_'):
        s=slug_of(d)
        if s: artists_by_slug[s]=d

fixed=0; removed=0; crew_kept=0; no_primary=0
report=[]
for d in sorted(os.listdir(ENT)):
    if not d.startswith('album_'): continue
    rp=f"{ENT}/{d}/relations.json"
    try: r=json.load(open(rp,encoding='utf-8'))
    except: continue
    artists=set(r.get('artists') or [])
    if not artists: continue
    if d in CREW:
        crew_kept+=1; continue
    # primary z tracků
    pa=collections.Counter()
    for t in (r.get('tracks') or []):
        try: tr=json.load(open(f"{ENT}/{t}/relations.json",encoding='utf-8'))
        except: continue
        for a in (tr.get('primaryArtist') or []): pa[a]+=1
    primary=set()
    if pa:
        total=sum(pa.values())
        top=pa.most_common(1)[0][1] if pa else 0
        # primary = umělci s == top (duo/trio rovnocenní)
        primary={a for a,c in pa.items() if c==top} if top>=max(1,total*0.4) else set()
    # fallback: desc "od X"
    if not primary:
        m=json.load(open(f"{ENT}/{d}/meta.json",encoding='utf-8'))
        desc=m.get('description','')
        mm=re.search(r'\b(?:od|album)\s+([A-Za-zÁ-ž\-]+)', desc)
        if mm:
            cand=mm.group(1).lower()
            for aid in artists:
                if slug_of(aid).lower()==cand: primary.add(aid)
    if not primary:
        no_primary+=1; continue
    if artists==primary: continue
    feats=artists-primary
    fixed+=1; removed+=len(feats)
    report.append((d,sorted(primary),sorted(feats)))
    if WRITE:
        r['artists']=sorted(primary)
        json.dump(r,open(rp,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(rp,'a').write('\n')

print(f"{'ZAPSÁNO' if WRITE else 'DRY'}: opraveno {fixed} alb, odebráno {removed} feat, crew {crew_kept}, bez-primary {no_primary}")
if not WRITE:
    for d,p,f in report[:12]:
        print(f'  {d}: primary={p} feat={f}')
