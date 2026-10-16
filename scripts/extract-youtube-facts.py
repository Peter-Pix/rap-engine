#!/usr/bin/env python3
"""Fáze 3.2 — YouTube interview → signály (claimy k ověření).

Stáhne transkripty interview s CZ/SK rappery z faktografických kanálů a
extrahuje SIGNÁLY (claimy) — NIKOLI fakta. Každý claim musí být ověřen
proti autoritě (Wikipedia/Discogs/DB), než se zapíše.

Kanály (faktografické, ověřené): BangerTV, very nice, Real Talk, THE MAG.

NEPOUŽÍVÁ YouTube Data API kvótu:
- yt-dlp = nalezení video ID (ytsearch)
- youtube-transcript-api = transkript (cs)

Použití:
  python3 scripts/extract-youtube-facts.py [--artist "Ektor"] [--limit N] [--write]
"""
import json,os,subprocess,sys,re,unicodedata
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=os.path.join(ROOT,".data","youtube-claims.json")
VENV=os.path.join(ROOT,".venv","bin","python")

# KANÁLY + jejich rappeři (ověřeno ručně 16.10.)
KNOWN={
  "Ektor": ["VJHoL83kFms","eYnL00iZy5I"],  # BangerTV + very nice
  "Hard Rico": ["V3haWN5zn28"],  # Real Talk "Ve vazbě jsem si psal sám se sebou"
  "Smack One": ["4k3cZ2rTZcc"],  # THE MAG "Rádio Spin je v hajzlu"
  "PTK": ["uGb8EhXgzpM"],  # THE MAG "Nenávidím popové sračky"
  "Rytmus": ["yNrmCuo3Lm0"],  # THE MAG "Yzo otevřel O2 arénu"
}

# rappeři k prohledání (underground, špatně pokrytí Discogs/MB)
ARTISTS=["Ektor","Hard Rico","Smack","Smack One","Separ","PTK","Rytmus","Momo",
         "Kontrafakt","Yzomandias","Sharlota","Sergei Barracuda","Loko Loko",
         "Tony Blakk","Mikýř","Decky","Hugo Toxxx","Dollar Prync"]

def norm(s):
    s=unicodedata.normalize('NFKD',s or '')
    return ''.join(c for c in s if not unicodedata.combining(c)).lower()

def ytdlp_search(q,n=3):
    r=subprocess.run(['yt-dlp',f'ytsearch{n}:{q}','--get-id','--get-title'],
                     capture_output=True,text=True,timeout=60)
    lines=[l for l in r.stdout.strip().split('\n') if l]
    out=[]
    for i in range(0,len(lines)-1,2):
        out.append({'title':lines[i],'id':lines[i+1]})
    return out

def fetch_transcript(vid):
    code=f'''
from youtube_transcript_api import YouTubeTranscriptApi
import json
for langs in (["cs"],["sk"],["cs","sk"]):
        try:
            tr=YouTubeTranscriptApi().fetch("{vid}", languages=langs)
            text=" ".join(s.text for s in tr)
            print(json.dumps({{"ok":True,"text":text,"n":len(tr),"lang":langs[0]}}))
            break
        except Exception as e:
            last=str(e)[:80]
else:
    print(json.dumps({{"ok":False,"err":last}}))
'''
    r=subprocess.run([VENV,'-c',code],capture_output=True,text=True,timeout=90)
    try:
        return json.loads(r.stdout.strip().split('\n')[-1])
    except:
        return {'ok':False,'err':r.stderr[:80]}

# SIGNÁLOVÉ VZORY (claimy s čísly/featy/lokacemi)
YEAR_RE=re.compile(r'\b(19\d\d|20\d\d)\b')
FEAT_KW=['feat','ft\\.','s ','host']
LOC_KW=['Kladno','Praha','Praze','Brno','Ostrava','Bratislava','Košice','Cheb',
        'Liberec','Zlín','Česko','Česk','Slovensko','Slovensk','Handlová','Lučenec']

def extract_signals(text):
    """Vytáhne signály: okna (sliding window) kolem klíčových faktů.

    Transkripty auto-gen NEMAJÍ interpunkci → nelze splitnout po větách.
    Místo toho: najít klíčové značky (rok/feat/album/lokace) a vzít okolí.
    """
    signals=[]
    seen=set()
    low=norm(text)
    # klíčové značky
    marks=[]
    for m in YEAR_RE.finditer(text):
        marks.append(m.start())
    for kw in ['feat','feature','host']:
        for m in re.finditer(kw, low):
            marks.append(m.start())
    for kw in ['album','deska','desku','track','singl','platina','O2']:
        for m in re.finditer(kw, low):
            marks.append(m.start())
    # unikátní + seřadit
    marks=sorted(set(marks))
    for i in marks:
        # okno ±150 znaků
        lo=max(0,i-150); hi=min(len(text),i+200)
        win=text[lo:hi].strip()
        # dedup přes posun okna
        key=lo//100
        if key in seen: continue
        seen.add(key)
        if len(win)<30: continue
        signals.append(win)
    return signals

def main():
    only=sys.argv[sys.argv.index('--artist')+1] if '--artist' in sys.argv else None
    limit=int(sys.argv[sys.argv.index('--limit')+1]) if '--limit' in sys.argv else None
    artists=ARTISTS if not only else [only]

    # načíst existující
    res={}
    if os.path.exists(OUT):
        res=json.load(open(OUT,encoding='utf-8'))

    for a in artists:
        if limit and len(res)>=limit: break
        print(f'\n=== {a} ===',flush=True)
        # 1) známá videa (pokud ručně ověřená)
        vids=KNOWN.get(a,[])
        # 2) search přes yt-dlp
        if not vids:
            for q in [f'{a} rozhovor rap',f'{a} interview rap']:
                for it in ytdlp_search(q,3):
                    if it['id'] not in vids:
                        vids.append(it['id'])
                if vids: break
        res[a]={'videos':[]}
        for vid in vids[:3]:
            tr=fetch_transcript(vid)
            if tr.get('ok'):
                sig=extract_signals(tr['text'])
                res[a]['videos'].append({'id':vid,'signals':sig,'n_signals':len(sig)})
                print(f'  {vid}: {len(tr["text"])} znaků, {len(sig)} signálů',flush=True)
            else:
                res[a]['videos'].append({'id':vid,'error':tr.get('err')})
                print(f'  {vid}: ERR {tr.get("err")}',flush=True)
        json.dump(res,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)

    print(f'\nDONE: {len(res)} umělců → {OUT}')

if __name__=='__main__':
    main()
