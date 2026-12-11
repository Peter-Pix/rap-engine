#!/usr/bin/env python3
"""Ingest várky krátkých interview (<1h) — jednorázový, přidává do SPECS ingest-interviews.py."""
import json, re, subprocess, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache"
WRITE = "--write" in sys.argv

SPECS = [
    ("Dollar Prync", "DOLLAR PRYNC I very nice podcast #64", "very nice"),
    ("Gleb", "Gleb - Zvuková revoluce!", "Real Talk"),
    ("Dušan Vlk", "DUŠAN VLK: Kde se rap prolíná s punkem?", "REFRESHER"),
    ("Dame", "Dame: Ľudia na mňa pozerajú, lebo si myslia, že idem", "REFRESHER"),
    ("Tisci", "TISCI - Raper Podnikateľ Vizionár | Cesta za Strihom", "Tichenzo"),
    ("AstralKid22", "AstralKid22: V štúdiu nepotrebujem nikoho, rap aj produ", "GoOut"),
    ("DeSade", "Výstřik během koncertu jako součást umění", "Koho to zajímá?"),
    ("Berlin Manson", "Berlin Manson: Jsme kapela krizí", "Full Moon"),
]

def slugify(s):
    m = {"á":"a","ä":"a","č":"c","ď":"d","é":"e","ě":"e","í":"i","ľ":"l","ĺ":"l",
         "ň":"n","ó":"o","ö":"o","ô":"o","ř":"r","š":"s","ť":"t","ú":"u","ů":"u",
         "ü":"u","ý":"y","ž":"z"}
    s = s.lower(); s = "".join(m.get(c,c) for c in s)
    return re.sub(r"[^a-z0-9]+","-",s).strip("-")

def search(query, limit=5):
    cmd = ["yt-dlp", f"ytsearch{limit}:{query}",
           "--print","%(id)s\t%(title)s\t%(channel)s\t%(duration)s\t%(upload_date)s",
           "--skip-download","--no-warnings","--no-playlist","--no-progress"]
    try: out = subprocess.run(cmd,capture_output=True,text=True,timeout=60)
    except Exception: return []
    res=[]
    for ln in out.stdout.strip().split("\n"):
        p=ln.split("\t")
        if len(p)<5: continue
        vid,title,ch,dur,date=p[0],p[1],p[2],p[3],p[4]
        try: ds=int(dur) if dur not in("NA","") else 0
        except: ds=0
        res.append({"videoId":vid,"title":title,"channel":ch,"durationSeconds":ds,"publishedAt":(date[:4]+"-"+date[4:6]+"-"+date[6:8]) if len(date)==8 else ""})
    return res

def load_artists():
    ent = json.loads((CACHE/"entities.json").read_text())
    out={}
    for e in ent.values():
        if e.get("type")=="artist":
            out[unicodedata.normalize("NFD",e["title"]).encode("ascii","ignore").decode().lower()]=e["id"]
    return out

artists = load_artists()
created=[]
for artist_title, query, ch_kw in SPECS:
    key = unicodedata.normalize("NFD",artist_title).encode("ascii","ignore").decode().lower()
    aid = artists.get(key)
    items = search(query)
    best = next((i for i in items if ch_kw.lower() in i["channel"].lower()), None)
    if best is None and items:
        best = next((i for i in items if 600 <= i["durationSeconds"] <= 3600), None)
    if not best:
        print(f"  ⚠️ {artist_title}: NENALEZENO")
        continue
    print(f"  {'✍️' if WRITE else '👀'} {artist_title} → {best['title'][:50]} | {best['channel'][:20]} | {best['durationSeconds']//60}m")
    slug = slugify(best["title"])[:80].rstrip("-")
    iid = f"interview_{slug}"
    meta = {"id":iid,"type":"interview","slug":slug,"title":best["title"],
            "description":f"Rozhovor s {artist_title} — {best['channel']} ({best['publishedAt'][:4]}).",
            "publishedAt":best["publishedAt"],"youtubeId":best["videoId"],"channel":best["channel"],
            "durationSeconds":best["durationSeconds"],
            "sourceUrls":[f"https://www.youtube.com/watch?v={best['videoId']}"],"verification":"verified"}
    rel = {"interviewee":[aid] if aid else [],"mentions":[]}
    mdx = f"## Rozhovor\n\n[{best['title']}](https://www.youtube.com/watch?v={best['videoId']}) — rozhovor s [{artist_title}](/raperi/{slugify(artist_title)}), kanál {best['channel']} ({best['publishedAt'][:4]}).\n"
    if WRITE and aid:
        p = ENT/iid; p.mkdir(parents=True,exist_ok=True)
        (p/"meta.json").write_text(json.dumps(meta,ensure_ascii=False,indent=2)+"\n")
        (p/"relations.json").write_text(json.dumps(rel,ensure_ascii=False,indent=2)+"\n")
        (p/"entity.mdx").write_text(mdx)
        created.append(iid)
    elif not aid:
        print(f"     ⚠️ přeskočeno (bez artist ID)")
print(f"\n{'Zapsáno' if WRITE else 'Dry-run'}: {len(created)} rozhovorů.")
