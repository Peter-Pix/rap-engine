#!/usr/bin/env python3
"""
Obohatit tenké lokalitní stránky fakty z grafu („Plzeň efekt").

GA ukázala, že městské stránky rostou nejrychleji (Plzeň +8 900 %). Z 47 lokalit
je 32 tenkých (MDX < 800 znaků). Ten skript jim postaví faktický obsah z grafu:
kdo z města pochází, místní kolaborace, žánry, labely, zastoupení v databázi.

Pravidla:
- Jen fakta z grafu (ORIGINATES_FROM / HAS_GENRE / SIGNED_TO / hrany mezi místními).
- Žádná vymyšlená próza, žádné dohady.
- Bohaté lokality (>800 zn.) se NESAHÁ — mají editorský obsah.

Usage:
  python3 scripts/enrich-location-hubs.py          # dry-run (jen výpis)
  python3 scripts/enrich-location-hubs.py --write  # zapíše
"""

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTITIES = ROOT / "content" / "entities"

THIN_THRESHOLD = 800

# Město → země (standardní geografie). Země v MDX i do meta.region.
COUNTRY = {
    "Praha": "Česko", "Brno": "Česko", "Ostrava": "Česko", "Plzeň": "Česko",
    "Liberec": "Česko", "Ústí nad Labem": "Česko", "Jihlava": "Česko",
    "Cheb": "Česko", "České Budějovice": "Česko", "Hradec Králové": "Česko",
    "Karlovy Vary": "Česko", "Kladno": "Česko", "Tábor": "Česko",
    "Teplice": "Česko", "Brandýs nad Labem": "Česko", "Chomutov": "Česko",
    "Dobřichovice": "Česko", "Hostivice": "Česko", "Kolín": "Česko",
    "Kroměříž": "Česko", "Ostrov": "Česko", "Slaný": "Česko",
    "Starovice": "Česko", "Zlín": "Česko", "Olomouc": "Česko",
    "Pardubice": "Česko", "Rychnov nad Kněžnou": "Česko", "Česko": "Česko",
    "Bratislava": "Slovensko", "Košice": "Slovensko", "Trnava": "Slovensko",
    "Nitra": "Slovensko", "Handlová": "Slovensko", "Lučenec": "Slovensko",
    "Námestovo": "Slovensko", "Nové Mesto nad Váhom": "Slovensko",
    "Partizánske": "Slovensko", "Piešťany": "Slovensko", "Prešov": "Slovensko",
    "Ružomberok": "Slovensko", "Trenčín": "Slovensko",
    "Zlaté Moravce": "Slovensko", "Slovensko": "Slovensko",
    "Londýn": "Zahraničí", "Manchester": "Zahraničí",
    "Francie (jižní)": "Zahraničí", "Kišiněv": "Zahraničí",
}


def load_entities() -> dict:
    return json.loads((ROOT / ".content-cache" / "entities.json").read_text())


def load_graph() -> list:
    return json.loads((ROOT / ".content-cache" / "graph.json").read_text())


def build_location_stats(entities, graph):
    """loc_id → {artists, genres, labels, albums, collabs} — sbíráno per-interpret."""
    loc_ids = {e["id"] for e in entities.values() if e["type"] == "location"}
    artists_by_loc = defaultdict(list)
    for e in graph:
        if e["relation"] == "ORIGINATES_FROM" and e["to"] in loc_ids:
            artists_by_loc[e["to"]].append(e["from"])

    stats = {}
    for lid in loc_ids:
        local = set(artists_by_loc[lid])
        genres = Counter()
        labels = set()
        albums = set()
        collabs = Counter()
        for e in graph:
            if e["from"] in local:
                if e["relation"] == "HAS_GENRE":
                    genres[e["to"]] += 1
                elif e["relation"] == "SIGNED_TO":
                    labels.add(e["to"])
                elif e["relation"] == "HAS_ALBUM":
                    albums.add(e["to"])
            if e["from"] in local and e["to"] in local and e["from"] != e["to"]:
                collabs[tuple(sorted([e["from"], e["to"]]))] += 1
        stats[lid] = {"artists": sorted(local), "genres": genres,
                      "labels": labels, "albums": albums, "collabs": collabs}
    return stats


ROUTE_MAP = {
    "artist": "/raperi",
    "collective": "/kolektivy",
    "album": "/alba",
    "label": "/labely",
    "genre": "/zanry",
    "location": "/lokality",
    "producer": "/producenti",
    "scene": "/sceny",
    "style": "/styly",
}


def entity_link(entities, eid):
    e = entities.get(eid)
    if not e:
        return eid
    route = ROUTE_MAP.get(e["type"], "/raperi")
    return f"[{e['title']}]({route}/{e['slug']})"


def vazeb(n):
    if n == 1:
        return "vazba"
    if 1 < n < 5:
        return "vazby"
    return "vazeb"


def entity_title(entities, eid):
    e = entities.get(eid)
    return e["title"] if e else eid


def build_mdx(loc, stats, entities, country, deg):
    lid = loc["id"]
    title = loc["title"]
    s = stats.get(lid, {"artists": [], "genres": Counter(), "labels": set(),
                        "albums": set(), "collabs": Counter()})

    artists = sorted(set(s["artists"]), key=lambda a: deg.get(a, 0), reverse=True)
    n = len(artists)

    lines = ["---", f"id: {lid}", "type: location", f'title: "{title}"', "---", ""]
    lines.append(f"# {title}")
    lines.append("")
    lines.append(f"> **Země:** {country} · **Umělců z města:** {n}")
    lines.append("")

    if n == 0:
        lines.append("V databázi zatím nemáme interprety, kteří by se hlásili z tohoto místa.")
        lines.append("")
    else:
        lines.append("## Kdo odtud pochází")
        lines.append("")
        for aid in artists:
            d = deg.get(aid, 0)
            lines.append(f"- {entity_link(entities, aid)} — {d} {vazeb(d)}")
        lines.append("")

        if s["collabs"]:
            lines.append("## Místní kolaborace")
            lines.append("")
            for (a, b), cnt in s["collabs"].most_common(12):
                lines.append(f"- {entity_link(entities, a)} ↔ {entity_link(entities, b)} — {cnt}× společná vazba" + ("s" if cnt != 1 else ""))
            lines.append("")

        if s["genres"]:
            lines.append("## Žánrové zaměření")
            lines.append("")
            gs = ", ".join(
                f"[{entity_title(entities, g)}](/zanry/{entities[g]['slug']}) ({c})"
                for g, c in s["genres"].most_common(8)
                if g in entities
            )
            lines.append(f"Tvorba interpretů z města se nejčastěji pohybuje v žánrech: {gs}.")
            lines.append("")

        if s["labels"]:
            lines.append("## Labely")
            lines.append("")
            for lab in sorted(s["labels"]):
                le = entities.get(lab)
                if le:
                    lines.append(f"- [{le['title']}](/labely/{le['slug']})")
            lines.append("")

        lines.append("## Zastoupení v databázi")
        lines.append("")
        lines.append("| | |")
        lines.append("|---|---|")
        lines.append(f"| Interpreti | {n} |")
        lines.append(f"| Alba | {len(s['albums'])} |")
        lines.append(f"| Labely | {len(s['labels'])} |")
        lines.append("")

    return "\n".join(lines)


def main() -> int:
    write = "--write" in sys.argv
    entities = load_entities()
    graph = load_graph()
    stats = build_location_stats(entities, graph)

    deg = {}
    for e in graph:
        deg[e["from"]] = deg.get(e["from"], 0) + 1
        deg[e["to"]] = deg.get(e["to"], 0) + 1

    changed = []
    for d in sorted(ENTITIES.glob("location_*")):
        meta = json.loads((d / "meta.json").read_text()) if (d / "meta.json").exists() else {}
        mdx_path = d / "entity.mdx"
        mdx = mdx_path.read_text() if mdx_path.exists() else ""
        if len(mdx) >= THIN_THRESHOLD:
            continue  # bohatá lokalita — nesahat

        lid = meta.get("id", d.name)
        title = meta.get("title", "")
        country = COUNTRY.get(title, "")

        new_mdx = build_mdx(meta, stats, entities, country, deg)
        new_desc = None
        desc = meta.get("description", "")
        if not desc or len(desc) < 60:
            artists = sorted(set(stats.get(lid, {}).get("artists", [])))
            names = ", ".join(entity_title(entities, a) for a in artists[:6])
            new_desc = f"Rapová scéna města {title} ({country}). Interpreti: {names}." if names else f"Lokalita v databázi CZ/SK rapu."

        region = meta.get("region")
        new_region = country if (not region and country) else None

        changed.append((d.name, title, len(mdx), new_desc, new_region, new_mdx))
        print(f"{'✍️ ' if write else '👀 '} {title}: {len(mdx)} zn. → nový obsah ({len(new_mdx)} zn.)"
              + (f" + desc" if new_desc else "") + (f" + region={new_region}" if new_region else ""))

    if write and changed:
        for name, title, _, new_desc, new_region, new_mdx in changed:
            d = ENTITIES / name
            (d / "entity.mdx").write_text(new_mdx + "\n")
            if new_desc or new_region:
                meta = json.loads((d / "meta.json").read_text())
                if new_desc:
                    meta["description"] = new_desc
                if new_region:
                    meta["region"] = new_region
                (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
        print(f"\nZapsáno {len(changed)} lokalit.")
    else:
        print(f"\nDry-run: {len(changed)} lokalit by se změnilo. Pro zápis: --write")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
