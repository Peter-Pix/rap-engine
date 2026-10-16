#!/usr/bin/env python3
"""Fáze 3.1 — doplní bio data (realName/birthDate/city/note) z Wikipedia extracts.

Stáhne Wikipedia extract (čistý text, ne wikitext) a extrahuje:
- realName: "vlastním jménem X" / "rozená X"
- birthDate: "(* DD. měsíc RRRR" → ISO YYYY-MM-DD
- city: místo narození (za datem v závorce)

DRY_RUN default (--write pro zápis).

Použití: python3 scripts/backfill-wiki-bio.py [--write] [--only NAME] [--limit N]
"""
import json,os,sys,re,time,unicodedata,urllib.request,urllib.parse
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
WRITE="--write" in sys.argv
ONLY=sys.argv[sys.argv.index('--only')+1] if '--only' in sys.argv else None
LIMIT=int(sys.argv[sys.argv.index('--limit')+1]) if '--limit' in sys.argv else None
UA={'User-Agent':'RKGBot/1.0 (petrpiskacek@gmail.com)'}

MESICE={'ledna':1,'února':2,'března':3,'dubna':4,'května':5,'června':6,'července':7,
        'srpna':8,'září':9,'října':10,'listopadu':11,'prosince':12,
        'januára':1,'februára':2,'marca':3,'apríla':4,'mája':5,'júna':6,'júla':7,
        'augusta':8,'septembra':9,'októbra':10,'novembra':11,'decembra':12}

def norm(s):
    s=unicodedata.normalize('NFKD',s or '')
    return ''.join(c for c in s if not unicodedata.combining(c)).lower()

def wiki_extract(lang,title):
    u=(f"https://{lang}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1"
       f"&titles={urllib.parse.quote(title)}&format=json&formatversion=2")
    for _ in range(3):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=20))
            pages=d.get('query',{}).get('pages',[])
            return pages[0].get('extract','') if pages else ''
        except Exception:
            time.sleep(3)
    return ''

def get_wiki_title(meta):
    for s in (meta.get('sourceUrls') or []):
        if isinstance(s,str) and 'wikipedia.org/wiki/' in s:
            return s.split('/wiki/')[-1].replace('_',' ')
    return None

def parse_birth(extract):
    # (* 7. prosince 1972 ...)  — datum + město
    m=re.search(r'\(\*\s*(\d{1,2})\.\s*([a-zá-ž]+)\s*(\d{4})[^)]*\)',extract,re.I)
    if not m: return None,None
    day=int(m.group(1)); mes=m.group(2).lower(); rok=int(m.group(3))
    if mes not in MESICE: return None,None
    return f"{rok:04d}-{MESICE[mes]:02d}-{day:02d}", None

def parse_realname(extract):
    # "rodným jménem X" má PRIORITU (skutečné jméno) před "vlastním jménem Y" (umělecké)
    m=re.search(r'rodným jménem\s+([A-ZÁ-Ž][a-zá-ž]+(?:\s+[A-ZÁ-Ž][a-zá-ž]+){0,3})',extract)
    if m: return m.group(1)
    m=re.search(r'vlastním jménem\s+([A-ZÁ-Ž][a-zá-ž]+(?:\s+[A-ZÁ-Ž][a-zá-ž]+){0,3})',extract)
    if m: return m.group(1)
    m=re.search(r'rozená\s+([A-ZÁ-Ž][a-zá-ž]+)',extract)
    if m: return m.group(1)
    return None

def parse_city(extract):
    # "(* 7. prosince 1972 Bratislava)" → město v závorce za datem
    m=re.search(r'\(\*\s*\d{1,2}\.\s*[a-zá-ž]+\s*\d{4}\s*,?\s*([A-ZÁ-Ž][a-zá-ž]+(?:\s+[A-ZÁ-Ž][a-zá-ž]+)?)',extract)
    if m: return m.group(1)
    return None

# najdi umělce s Wikipedia, co mají mezeru
artists=[]
for d in os.listdir(ENT):
    if not d.startswith('artist_'): continue
    mp=f'{ENT}/{d}/meta.json'
    m=json.load(open(mp,encoding='utf-8'))
    if not get_wiki_title(m): continue
    missing=[]
    if not m.get('birthDate'): missing.append('birthDate')
    if not m.get('realName'): missing.append('realName')
    if not m.get('city'): missing.append('city')
    if not missing: continue
    artists.append((d,m,missing))

if ONLY:
    artists=[a for a in artists if ONLY.lower() in a[1].get('title','').lower() or ONLY.lower() in a[0].lower()]

if LIMIT: artists=artists[:LIMIT]
print(f'umělců k doplnění: {len(artists)}')

stats={'birthDate':0,'realName':0,'city':0,'skip':0}
for aid,m,missing in artists:
    title=get_wiki_title(m)
    if not title: continue
    extract=''
    for lang in ['cs','sk']:
        extract=wiki_extract(lang,title)
        if extract and len(extract)>100: break
    if not extract:
        stats['skip']+=1
        continue
    changes={}
    if 'birthDate' in missing:
        bd,_=parse_birth(extract)
        if bd: changes['birthDate']=bd
    if 'realName' in missing:
        rn=parse_realname(extract)
        if rn: changes['realName']=rn
    if 'city' in missing:
        ct=parse_city(extract)
        if ct: changes['city']=ct
    if changes:
        mp=f'{ENT}/{aid}/meta.json'
        m2=json.load(open(mp,encoding='utf-8'))
        for k,v in changes.items():
            m2[k]=v; stats[k]+=1
        if WRITE:
            json.dump(m2,open(mp,'w',encoding='utf-8'),indent=2,ensure_ascii=False)
            open(mp,'a').write('\n')
        print(f"  {aid:30} {m.get('title','')[:20]:20} +{changes}")
    time.sleep(0.4)

print(f"\nDONE: {stats} | zapsáno={'ano' if WRITE else 'ne (dry-run)'}")
