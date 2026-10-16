#!/usr/bin/env python3
"""Fáze 3.2 — YouTube kanály umělců (playlist-first, chytrá kvóta).

Najde oficiální YouTube kanál + `- Topic` kanál pro každého umělce.
search.list = 100 units → dávkovat (max ~100 umělců/den na free tieru).

OVĚŘENÍ (lekce): title match + odlišit oficiální vs - Topic vs související.
Past: "Calin" → "Dr. Calin Pop" (rumunský politik), "Viktor Sheen" → "Calin"/"Milka".

Strategie kvóty:
- search (100 units) jen pro umělce BEZ existujícího YT odkazu
- channels.list (1 unit) pro detail (subs, verifikaci) jen při shodě

Použití: python3 scripts/youtube-find-channels.py [--write] [--limit N] [--only NAME] [--max-search N]
"""
import json,os,sys,urllib.request,urllib.parse,time,unicodedata,re
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
OUT=os.path.join(ROOT,".data","youtube-channels.json")
WRITE="--write" in sys.argv
ONLY=sys.argv[sys.argv.index('--only')+1] if '--only' in sys.argv else None
LIMIT=int(sys.argv[sys.argv.index('--limit')+1]) if '--limit' in sys.argv else None
MAXSEARCH=int(sys.argv[sys.argv.index('--max-search')+1]) if '--max-search' in sys.argv else 100

def getkey():
    for line in open(os.path.join(ROOT,'.env.local'),encoding='utf-8'):
        if line.startswith('YOUTUBE_API_KEY='):
            return line.split('=',1)[1].strip().strip('"').strip("'")
    raise SystemExit('YOUTUBE_API_KEY není v .env.local')
KEY=getkey()

def norm(s):
    s=unicodedata.normalize('NFKD',s or '')
    return ''.join(c for c in s if not unicodedata.combining(c)).lower()

def yt(url):
    """GET s respektováním YouTube rate limitu.

    - 429 (rate limit) → počkat a retry (YouTube reset ~100s)
    - 403 quotaExceeded → vyhodit (kvóta dne vyčerpána)
    """
    backoff=5
    while True:
        try:
            req=urllib.request.Request(url)
            r=urllib.request.urlopen(req,timeout=20)
            return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code==429:
                time.sleep(backoff)
                backoff=min(backoff*2, 60)
                continue
            if e.code==403:
                body=e.read().decode('utf-8','replace')
                if 'quota' in body.lower() or 'quotaExceeded' in body:
                    raise SystemExit('YouTube kvóta dne VYČERPÁNA (403 quotaExceeded) — přerušuji')
            raise
        except Exception:
            time.sleep(3)
            backoff=min(backoff*2,60)

def search_channels(q):
    d=yt("https://www.googleapis.com/youtube/v3/search?"+urllib.parse.urlencode(
        {'part':'snippet','q':q,'type':'channel','maxResults':10,'key':KEY}))
    return d.get('items',[])

def channel_detail(cid):
    d=yt("https://www.googleapis.com/youtube/v3/channels?"+urllib.parse.urlencode(
        {'part':'snippet,statistics','id':cid,'key':KEY}))
    it=d.get('items',[])
    if not it: return None
    return it[0]

def is_music_channel(cid):
    """Ověří, že kanál je hudební (topicCategories obsahuje Music/Hip hop)."""
    try:
        det=channel_detail(cid)
        if not det: return False, None
        tc=det.get('topicDetails',{}).get('topicCategories') or []
        subs=int(det.get('statistics',{}).get('subscriberCount') or 0)
        music=any('music' in c.lower() or 'hip' in c.lower() for c in tc)
        return music, subs
    except Exception:
        return False, None

def pick_channel(items,name):
    """Vybere oficiální kanál + topic kanál. Ověří oficialitu (hudební + subs).

    Vrací dict s official/topic + conf (high/ambiguous). Jen high confidence se píše.
    """
    nm=norm(name)
    topic=None; official=None; official_subs=0
    # 1) topic = auto-gen (title "X - Topic") — vždy hudební, bez ověření
    for it in items:
        tn=norm(it['snippet'].get('title',''))
        if tn.startswith(nm) and 'topic' in tn and len(tn) <= len(nm)+8:
            if not topic: topic=it['snippet']['channelId']
            continue
    # 2) official = přesná title shoda + ověřit hudební kanál
    for it in items:
        tn=norm(it['snippet'].get('title',''))
        if tn==nm:
            cid=it['snippet']['channelId']
            music, subs = is_music_channel(cid)
            # high confidence: hudební kanál NEBO subs > 1000 (známý umělec)
            if music or (subs and subs > 1000):
                if not official:
                    official=cid; official_subs=subs
                continue
            # nejistý: title shoda, ale není hudební a malé subs
            else:
                if not official:  # zapamatovat jako kandidáta, ale low confidence
                    official=cid; official_subs=subs
    # high confidence: oficiální kanál MUSÍ mít subs>1000 (známý umělec)
    # NEBO topic kanál (auto-gen, vždy legit).
    # subs<1000 + jen "Music" kategorie = fake/fan kanál → ambiguous.
    conf='high' if (official and official_subs and official_subs>1000) else 'ambiguous'
    return {'official':official,'topic':topic,'official_subs':official_subs,'conf':conf}

artists={}
for d in os.listdir(ENT):
    if not d.startswith('artist_'): continue
    try: m=json.load(open(f"{ENT}/{d}/meta.json",encoding='utf-8'))
    except: continue
    # přeskočit, pokud už má youtubeChannelId
    if m.get('youtubeChannelId'): continue
    artists[d]=m.get('title','')

if ONLY:
    artists={k:v for k,v in artists.items() if ONLY.lower() in v.lower() or ONLY.lower() in k.lower()}
    print(f'Filtr --only={ONLY}: {len(artists)}')

items=list(artists.items())
if LIMIT: items=items[:LIMIT]
# kvóta: omezení počtu search (100 units každý)
items=items[:MAXSEARCH]

res={}; found=0; nochan=0; err=0
t0=time.time()
for i,(aid,name) in enumerate(items,1):
    if not name: continue
    try:
        chans=search_channels(name)
        p=pick_channel(chans,name)
        res[aid]={'name':name,'official':p['official'],'topic':p['topic'],
                  'conf':p['conf'],'official_subs':p.get('official_subs')}
        if p['official'] or p['topic']:
            found+=1
            if p['official']:
                det=channel_detail(p['official'])
                if det:
                    res[aid]['subs']=det.get('statistics',{}).get('subscriberCount')
                    res[aid]['handle']=det['snippet'].get('customUrl')
        else:
            nochan+=1
        if WRITE and p['conf']=='high' and (p['official'] or p['topic']):
            fp=f"{ENT}/{aid}/meta.json"; m=json.load(open(fp,encoding='utf-8'))
            changed=False
            if p['official'] and not m.get('youtubeChannelId'):
                m['youtubeChannelId']=p['official']
                m['youtubeUrl']=f"https://www.youtube.com/channel/{p['official']}"
                changed=True
            if p['topic'] and not m.get('youtubeTopicChannelId'):
                m['youtubeTopicChannelId']=p['topic']
                changed=True
            if changed:
                json.dump(m,open(fp,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(fp,'a').write('\n')
        if i%10==0:
            json.dump(res,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
            print(f"  {i}/{len(items)} — found={found} nochan={nochan} err={err} ({time.time()-t0:.0f}s)",flush=True)
    except Exception as e:
        err+=1; res[aid]={'name':name,'error':str(e)[:60]}
        if i%10==0: json.dump(res,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
    # kvóta: search = 100 units, limit 10k/den → 100 searchů/den = 6s gap
    time.sleep(2.0)

json.dump(res,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print(f"\nDONE: found={found} | nochan={nochan} | err={err} | {time.time()-t0:.0f}s")
