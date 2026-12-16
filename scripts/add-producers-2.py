#!/usr/bin/env python3
"""Přidá 4 chybějící producenty (z našich claims) + dováže 3 existující rapper-producenty."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"

def slugify(s):
    m = {"á":"a","ä":"a","č":"c","ď":"d","é":"e","ě":"e","í":"i","ľ":"l","ĺ":"l",
         "ň":"n","ó":"o","ö":"o","ô":"o","ř":"r","š":"s","ť":"t","ú":"u","ů":"u",
         "ü":"u","ý":"y","ž":"z"}
    s = s.lower(); s = "".join(m.get(c,c) for c in s)
    return re.sub(r"[^a-z0-9]+","-",s).strip("-")

# (title, slug, description, [artist_ids], [source_urls])
NEW = [
    ("Donie Darko", "donie-darko",
     "Producent, který se podílel na albu Yzomandias (společně s Deckym a Dalybem).",
     ["artist_yzomandias"],
     ["https://cs.wikipedia.org/wiki/Yzomandias"]),
    ("Komander", "komander",
     "Producent, kterému Gleb platí za beaty 150–200 eur. Spolupracuje s Glebem.",
     ["artist_gleb"], []),
    ("Aroma", "aroma",
     "Slovenský producent, spolupracoval s Dušanem Vlkem (album rok draka a vlka s mulletom).",
     ["artist_duan-vlk"],
     ["https://genius.com/albums/Dusan-vlk-and-aroma/Rok-draka-a-vlka-s-mulletom"]),
    ("Shadow Dope", "shadow-dope",
     "Producent, spolupracoval s Lvcasem Dopem.",
     ["artist_lvcas-dope"], []),
]

for title, slug, desc, artists, srcs in NEW:
    iid = f"producer_{slug}"
    meta = {
        "id": iid, "type": "producer", "slug": slug, "title": title,
        "description": desc, "publishedAt": "2026-12-16",
        "verification": "verified", "sourceUrls": srcs,
    }
    rel = {"artists": artists, "labels": []}
    mdx = f"---\nid: {iid}\ntype: producer\ntitle: \"{title}\"\nstatus: published\n---\n\n{desc}\n"
    p = ENT / iid
    p.mkdir(parents=True, exist_ok=True)
    (p / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    (p / "relations.json").write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
    (p / "entity.mdx").write_text(mdx)
    print(f"✅ + producer_{slug} ({title}) -> {', '.join(artists)}")

# Dovazat 3 existující rapper-producenty (artists) k těm, kterým produkovali
LINKS = {
    "artist_huclberry": ["artist_smack"],
    "artist_vae-cortez": ["artist_smack"],
    "artist_peter-pann": ["artist_kali"],
}
for aid, produced_for in LINKS.items():
    rp = ENT / aid / "relations.json"
    r = json.loads(rp.read_text()) if rp.exists() else {}
    cur = set(r.get("artists", []) or [])
    added = []
    for a in produced_for:
        if a not in cur:
            cur.add(a); added.append(a)
    r["artists"] = sorted(cur)
    rp.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")
    print(f"🔗 {aid} -> přidáno: {', '.join(added) if added else 'nic (už bylo)'}")
