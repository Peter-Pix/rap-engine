#!/usr/bin/env python3
"""Přidá 14 ověřených producentů (z REFRESHER/Footshop/BBarak/Genius/Discogs)."""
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

# (title, slug, description, [artist_ids], [label_ids], source_url)
PRODUCERS = [
    ("Maiky Beatz", "maiky-beatz",
     "Slovenský producent, dvorní beatmaker Rytmuse. Jeden z nejvyhledávanějších producentů SK scény.",
     ["artist_rytmus"], [],
     "https://refresher.cz/41469-TOP10-Vyber-nejlepsich-ceskych-a-slovenskych-hudebnich-producentu-rapoveho-zanru"),
    ("NobodyListen", "nobodylisten",
     "Pražský DJ a producent, stojí za alternativním projektem VR/NOBODY. Produkoval i na albu Hype.",
     ["artist_pil-c"], [],
     "https://refresher.cz/41469-TOP10-Vyber-nejlepsich-ceskych-a-slovenskych-hudebnich-producentu-rapoveho-zanru"),
    ("Abe", "abe",
     "Producent a rider z H16. Stál za zvukem alba Sila i alba HYPE od Pil C.",
     ["artist_h16", "artist_pil-c"], [],
     "https://refresher.cz/41469-TOP10-Vyber-nejlepsich-ceskych-a-slovenskych-hudebnich-producentu-rapoveho-zanru"),
    ("Matej Straka", "matej-straka",
     "Slovenský producent, spolupracoval s Rytmusem a velkou částí SK scény.",
     ["artist_rytmus"], [],
     "https://refresher.cz/41469-TOP10-Vyber-nejlepsich-ceskych-a-slovenskych-hudebnich-producentu-rapoveho-zanru"),
    ("Ján Lednický", "jan-lednicky",
     "Slovenský klavírista a producent (alias Jofre), mistr Slovenska ve hře na klavír. Nejčastěji produkuje pro sebe, spolupracoval s Egem.",
     ["artist_ego"], [],
     "https://refresher.cz/41469-TOP10-Vyber-nejlepsich-ceskych-a-slovenskych-hudebnich-producentu-rapoveho-zanru"),
    ("Frank Flames", "frank-flames",
     "Trapový producent s charakteristickým vesmírným rukopisem. Produkoval pro Smacka (Chimera Pt. 2).",
     ["artist_smack"], [],
     "https://refresher.cz/41469-TOP10-Vyber-nejlepsich-ceskych-a-slovenskych-hudebnich-producentu-rapoveho-zanru"),
    ("Konex", "konex",
     "Producent labelu Milion+. Společně s Kamilem Hoffmannem vydal album Corretto, mixoval Yzomandiasův mixtape J.Eden 2.",
     ["artist_yzomandias", "artist_nik-tendo"], ["label_milion-plus"],
     "https://www.footshop.cz/blog/5-slovenskych-a-ceskych-producentov-ktorych-sa-oplati-sledovat/"),
    ("Nuri", "nuri",
     "Slovenský producent z Khans, dvorní beatmaker Sameye a Zaye.",
     ["artist_samey", "artist_zayo"], [],
     "https://www.footshop.cz/blog/5-slovenskych-a-ceskych-producentov-ktorych-sa-oplati-sledovat/"),
    ("Kamil Hoffmann", "kamil-hoffmann",
     "Producent spjatý s Milion+, společně s Konexem vydal album Corretto.",
     ["artist_yzomandias"], ["label_milion-plus"],
     "https://www.footshop.cz/blog/5-slovenskych-a-ceskych-producentov-ktorych-sa-oplati-sledovat/"),
    ("Cheppy Beats", "cheppy-beats",
     "Beatmaker známý díky spolupráci s Maniakem.",
     ["artist_maniak"], [],
     "https://www.bbarak.cz/cheppy-beats-nase-scena-je-hlavne-o-vztazich-muzes-byt-dobry-producent-ale-kdyz-jsi-kokot-lidi-s-tebou-nebudou-chtit-spolupracovat/"),
    ("Chlupski", "chlupski",
     "Producent, podílel se na Smackově trilogii Chimera.",
     ["artist_smack"], [],
     "https://genius.com/albums/Smack/Chimera-part-1-lion"),
    ("Dryman", "dryman",
     "Producent, podílel se na Smackově trilogii Chimera.",
     ["artist_smack"], [],
     "https://genius.com/albums/Smack/Chimera-part-1-lion"),
    ("Norbert Ronin", "norbert-ronin",
     "Producent, autor beatu ke Smackově skladbě Bolest (Chimera Pt. 2).",
     ["artist_smack"], [],
     "https://www.discogs.com/release/16376916"),
    ("Freezer", "freezer",
     "Producent, podílel se na Smackově Chimera Part 1: Lion.",
     ["artist_smack"], [],
     "https://genius.com/albums/Smack/Chimera-part-1-lion"),
]

created = []
for title, slug, desc, artists, labels, src in PRODUCERS:
    iid = f"producer_{slug}"
    meta = {
        "id": iid, "type": "producer", "slug": slug, "title": title,
        "description": desc,
        "publishedAt": "2026-12-16",
        "verification": "verified",
        "sourceUrls": [src],
    }
    rel = {"artists": artists, "labels": labels}
    mdx = f"---\nid: {iid}\ntype: producer\ntitle: \"{title}\"\nstatus: published\n---\n\n{desc}\n\n## Zdroj\n\n[{title}]({src}) — ověřeno online (prosinec 2026).\n"
    p = ENT / iid
    p.mkdir(parents=True, exist_ok=True)
    (p / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    (p / "relations.json").write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
    (p / "entity.mdx").write_text(mdx)
    created.append(title)

print(f"✅ Vytvořeno {len(created)} producentů:")
for t in created:
    print(f"  - {t}")
