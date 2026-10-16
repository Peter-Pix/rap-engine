#!/usr/bin/env python3
"""Fáze 3.2 — Discogs backfill pro umělce bez identifikátoru.

Discogs API BEZ tokenu: rate limit 25 req/min (reset ~60s).
Denní limit neautentizovaný ~ 1000 req/den → proto dávkovat.

OVĚŘENÍ: profile signál (CZ/SK/rap) POVINNÝ — title match nestačí
(cizí namesake: Smack=NJ house, PTK=German rapper).

Použití: python3 scripts/backfill-discogs.py [--write] [--limit N] [--only NAME]
"""
import json,os,sys,urllib.request,urllib.parse,time,unicodedata
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
OUT=os.path.join(ROOT,".data","discogs-backfill.json")
WRITE="--write" in sys.argv
UA={'User-Agent':'4rap-research/1.0 (ppix50@gmail.com)'}
LIMIT=int(sys.argv[sys.argv.index('--limit')+1]) if '--limit' in sys.argv else None
ONLY=sys.argv[sys.argv.index('--only')+1] if '--only' in sys.argv else None

def norm(s):
    s=unicodedata.normalize('NFKD',s or '')
    return ''.join(c for c in s if not unicodedata.combining(c)).lower()

def discogs(url):
    """GET s respektováním rate limitu (25/min, reset 60s).

    Preventivně čeká, když zbývá málo requestů (aby se nenarazilo na 429).
    """
    while True:
        try:
            req=urllib.request.Request(url,headers=UA)
            r=urllib.request.urlopen(req,timeout=20)
            rem=int(r.headers.get('X-Discogs-Ratelimit-Remaining','25'))
            if rem <= 2:
                # skoro vyčerpáno → počkat na reset (60s)
                time.sleep(62)
            return json.load(r), r.headers
        except urllib.error.HTTPError as e:
            if e.code==429:
                time.sleep(62)
                continue
            raise
        except Exception:
            time.sleep(8)

def search_artist(name):
    d,_=discogs("https://api.discogs.com/database/search?"+urllib.parse.urlencode(
        {'q':name,'type':'artist','per_page':4}))
    return d.get('results',[])

def artist_detail(did):
    d,_=discogs(f"https://api.discogs.com/artists/{did}")
    return d

CZ_SK_GEO=['czech','slovak','slovensk','praha','prague','bratislav','česko','česk','slovensko','liberec','brno','ostrava','plzeň','písek','cheb','košice','trenčín','piešťany','trnava','handlová','tábor','kolín','slaný','partizánske','zlaté moravce','lučenec','dobřichovice','bánská bystrica']

def geo_signal(profile):
    p=norm(profile)
    if not p: return False
    return any(s in p for s in CZ_SK_GEO)

def pick(cands,name,realname='',city=''):
    nm=norm(name)
    rn=norm(realname)
    ct=norm(city)
    exact=[c for c in cands if norm(c.get('title',''))==nm]
    def strong(det):
        # silný signál = realName match NEBO city match NEBO CZ/SK geo
        if rn and norm(det.get('realname') or '')==rn: return True
        prof=norm(det.get('profile') or '')
        if ct and ct and ct in prof: return True
        return geo_signal(prof)
    for c in exact[:3]:
        try:
            det=artist_detail(c['id'])
            if strong(det): return c['id'],'exact+profile'
        except: pass
        time.sleep(0.5)
    for c in cands[:3]:
        if c in exact: continue
        try:
            det=artist_detail(c['id'])
            if strong(det): return c['id'],'profile'
        except: pass
        time.sleep(0.5)
    if exact: return None,'ambiguous-noprofile'
    return None,'none'

artists={}
for d in os.listdir(ENT):
    if not d.startswith('artist_'): continue
    try: m=json.load(open(f"{ENT}/{d}/meta.json",encoding='utf-8'))
    except: continue
    if not m.get('discogsId'): artists[d]=m.get('title','')

if ONLY:
    artists={k:v for k,v in artists.items() if ONLY.lower() in v.lower() or ONLY.lower() in k.lower()}
    print(f'Filtr --only={ONLY}: {len(artists)}')

items=list(artists.items())
if LIMIT: items=items[:LIMIT]

res={}; written=0; ok=0; amb=0; none=0; err=0
t0=time.time()
for i,(aid,name) in enumerate(items,1):
    if not name: continue
    try:
        cands=search_artist(name)
        m0=json.load(open(f'{ENT}/{aid}/meta.json',encoding='utf-8'))
        did,conf=pick(cands,name,m0.get('realName',''),m0.get('city',''))
        res[aid]={'name':name,'discogsId':did,'conf':conf}
        if did: ok+=1
        elif conf.startswith('ambiguous'): amb+=1
        elif conf=='none': none+=1
        if did and WRITE:
            p=f"{ENT}/{aid}/meta.json"; m=json.load(open(p,encoding='utf-8'))
            if not m.get('discogsId'):
                m['discogsId']=did; m['discogsUrl']=f"https://www.discogs.com/artist/{did}"
                json.dump(m,open(p,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(p,'a').write('\n')
                written+=1
        # progress + persist každých 10
        if i%10==0:
            json.dump(res,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
            el=time.time()-t0
            print(f"  {i}/{len(items)} — ok={ok} amb={amb} none={none} err={err} ({el:.0f}s)",flush=True)
    except Exception as e:
        err+=1; res[aid]={'name':name,'error':str(e)[:60]}
        if i%10==0: json.dump(res,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
    time.sleep(1.2)  # ~25 req/min při search+detail (2 req) → 1.2s mezi umělci

json.dump(res,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print(f"\nDONE: ok={ok} | ambiguous={amb} | none={none} | err={err} | zapsáno={written} | {time.time()-t0:.0f}s")
