#!/usr/bin/env python3
"""
Ingest rozhovorů (YouTube interview) jako `interview` entity.

Fetch přes yt-dlp `ytsearch` (žádná YouTube Data API kvóta, žádný 429).
Write: content/entities/interview_<slug>/ (meta.json + relations.json + entity.mdx).

Použití:
  python3 scripts/ingest-interviews.py            # dry-run
  python3 scripts/ingest-interviews.py --write
"""
import json
import re
import subprocess
import sys
import time
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
CACHE = ROOT / ".content-cache"
WRITE = "--write" in sys.argv

# (artist title, query, channel keyword)
SPECS = [
    # ── várka 2 (22 interpretů) ──────────────────────────────────────
    ("DJ Wich", "DJ Wich Ze slov Resta jsem byl naměkko", "Bbarak"),
    ("DJ Wich", "Maniak DJ Wich Mladí rappeři nemají respekt", "REFRESHER"),
    ("Maniak", "MANIAK 10 tracků za 10 dní", "Evropa 2"),
    ("Maniak", "Maniak Historicky první Real Talk", "Real Talk"),
    ("Paulie Garand", "Paulie Garand Štěpán Urban Naše životy", "REFRESHER"),
    ("Paulie Garand", "Paulie Garand ODD Voda z Fontán", "Bbarak"),
    ("Separ", "SEPAR DMSRCRDS RECAST", "Duklock"),
    ("James Cole", "JAMES COLE Přestal jsem si lhát", "very nice"),
    ("James Cole", "JAMES COLE JSEM ZKUŘKA ALKOHOLIK", "THE MAG"),
    ("Kato", "podcast SK8SHOP 144 Matěj Homola a Kato", "Sk8shop"),
    ("Idea", "HeroezTalk IDEA Dealuju s tím co mám", "Real Talk"),
    ("Idea", "Rest Idea Radimo Jsme závislí na beatech", "REFRESHER"),
    ("PTK", "PTK icedoutPTK RECAST", "Duklock"),
    ("PTK", "PTK NENÁVIDÍM POPOVÉ", "THE MAG"),
    ("CA$HANOVA BULHAR", "CA$HANOVA BULHAR ROZHOVOR PO 5 LETECH", "DVOJLITRBOYZZ"),
    ("CA$HANOVA BULHAR", "CA$HANOVA BULHAR very nice podcast", "very nice"),
    ("Orion", "Orion Nechci skončit sám a ožralej", "Real Talk"),
    ("Orion", "ORION very nice podcast", "very nice"),
    ("Marpo", "MARPO Scéna se mi směje že dělám country", "Evropa 2"),
    ("Rest", "Rest Čas hulit", "Real Talk"),
    ("Rest", "Rest Idea Radimo Jsme závislí na beatech", "REFRESHER"),
    ("MC Gey", "MC GEY Dlouho jsem se cítil nepřijatý", "very nice"),
    ("MC Gey", "Přestal jsem chlastat a zjistil", "REFRESHER"),
    ("Hasan", "HASAN rozhovor Rap News", "Evropa 2"),
    ("Sergei Barracuda", "SERGEI BARRACUDA Jsem slavný samotář", "very nice"),
    ("Sergei Barracuda", "SERGEI BARRACUDA PŘESTAL JSEM S KOKSEM", "THE MAG"),
    ("Smack", "SMACK ONE Není mi sympatický ukňouraný pop", "Evropa 2"),
    ("Smack", "SMACK ONE Rádio Spin je v hajzlu", "THE MAG"),
    ("Bobby Blaze", "Bobby Blaze V Anglii nekontrolují řidičák", "THE MAG"),
    ("Řezník", "Vulgární a naprosto nekorektní rozhovor", "V.O.X"),
    ("Řezník", "FOTBAL JE PRO DEBILY KAZETA", "Herna"),
    ("Refew", "REFEW LUCAS Kolik prodat lístků", "Kid Ajvn"),
    ("Lvcas Dope", "LVCAS DOPE Žiju nový život", "very nice"),
    ("Lvcas Dope", "BUZE VZESTUP A PÁD LVCAS DOPE", "Filosofie Rapu"),
    ("ADiss", "ADISS Nová škola mi nemá čo povedať", "Ruka Hore"),
    ("Mike Trafik", "MIKE TRAFIK PSH je můj nejúspěšnější projekt", "very nice"),
]


def slugify(s):
    mapping = {
        "á": "a", "ä": "a", "č": "c", "ď": "d", "é": "e", "ě": "e",
        "í": "i", "ľ": "l", "ĺ": "l", "ň": "n", "ó": "o", "ö": "o",
        "ô": "o", "ř": "r", "š": "s", "ť": "t", "ú": "u", "ů": "u",
        "ü": "u", "ý": "y", "ž": "z",
    }
    s = s.lower()
    s = "".join(mapping.get(c, c) for c in s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def ytdlp_search(query, limit=4):
    cmd = [
        "yt-dlp", f"ytsearch{limit}:{query}",
        "--print", "%(id)s\t%(title)s\t%(channel)s\t%(duration)s\t%(upload_date)s",
        "--skip-download", "--no-warnings", "--no-playlist", "--no-progress",
    ]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    except Exception:
        return []
    res = []
    for ln in out.stdout.strip().split("\n"):
        parts = ln.split("\t")
        if len(parts) < 5:
            continue
        vid, title, channel, dur, date = parts[0], parts[1], parts[2], parts[3], parts[4]
        try:
            dur_s = int(dur) if dur and dur != "NA" else 0
        except ValueError:
            dur_s = 0
        pub = f"{date[:4]}-{date[4:6]}-{date[6:8]}" if len(date) == 8 else ""
        res.append({
            "videoId": vid, "title": title, "channel": channel,
            "durationSeconds": dur_s, "publishedAt": pub,
        })
    return res


def load_artists():
    ent = json.loads((CACHE / "entities.json").read_text())
    out = {}
    for e in ent.values():
        if e.get("type") == "artist":
            out[unicodedata.normalize("NFD", e["title"]).encode("ascii", "ignore").decode().lower()] = e["id"]
    return out


def main():
    artists = load_artists()
    created = []

    for artist_title, query, channel_kw in SPECS:
        artist_id = None
        key = unicodedata.normalize("NFD", artist_title).encode("ascii", "ignore").decode().lower()
        if key in artists:
            artist_id = artists[key]

        items = ytdlp_search(query)
        best = None
        for it in items:
            if channel_kw.lower() in it["channel"].lower():
                best = it
                break
        if best is None and items:
            # fallback: první DLOUHÉ video (rozhovor ≥ 10 min) — nikdy ne krátký klip
            best = next((it for it in items if it["durationSeconds"] >= 600), None)

        if not best:
            print(f"  ⚠️ {artist_title} — {query}: NENALEZENO")
            continue

        best["artist"] = artist_title
        best["artistId"] = artist_id
        created.append(best)
        print(f"  {'✍️' if WRITE else '👀'} {artist_title} → {best['title'][:55]} | {best['channel'][:22]} | {best['durationSeconds']//60}m | {best['publishedAt']}")

    # write
    for d in created:
        if not d["artistId"]:
            print(f"  ⚠️ přeskočeno (bez artist ID): {d['title']}")
            continue
        slug = slugify(d["title"])[:80].rstrip("-")
        iid = f"interview_{slug}"
        meta = {
            "id": iid,
            "type": "interview",
            "slug": slug,
            "title": d["title"],
            "description": f"Rozhovor s {d['artist']} — {d['channel']} ({d['publishedAt'][:4]}).",
            "publishedAt": d["publishedAt"],
            "youtubeId": d["videoId"],
            "channel": d["channel"],
            "durationSeconds": d["durationSeconds"],
            "sourceUrls": [f"https://www.youtube.com/watch?v={d['videoId']}"],
            "verification": "verified",
        }
        rel = {
            "interviewee": [d["artistId"]],
            "mentions": [],
        }
        mdx = f"## Rozhovor\n\n[{d['title']}](https://www.youtube.com/watch?v={d['videoId']}) — rozhovor s [{d['artist']}](/raperi/{slugify(d['artist'])}), kanál {d['channel']} ({d['publishedAt'][:4]}).\n"
        if WRITE:
            p = ENT / iid
            p.mkdir(parents=True, exist_ok=True)
            (p / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
            (p / "relations.json").write_text(json.dumps(rel, ensure_ascii=False, indent=2) + "\n")
            (p / "entity.mdx").write_text(mdx)

    print(f"\n{'Zapsáno' if WRITE else 'Dry-run'}: {len(created)} rozhovorů.")


if __name__ == "__main__":
    main()
