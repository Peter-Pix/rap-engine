#!/usr/bin/env python3
"""
V3 — dvouprůchodová extrakce claimů (matcher najde zmínky → LLM extrahuje claim per zmínku).

Průchod 1 (deterministický): declension-aware matcher najde VŠECHNY zmínky entit
    v přepisu (vč. "Wichem" → DJ Wich, "Niktendem" → Nik Tendo).
Průchod 2 (gpt-4o): pro každou zmínku vytáhne okolní kontext a extrahuje claim
    (quote + predicate + value). Krátký úsek → přesný, nic se neztrácí.
Validace: quote musí být doslovně v přepisu, jinak zahodím.

Použití:
  python3 scripts/extract-claims.py --only-slug bobby-blaze
"""
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"

KEY = None
for line in (ROOT / ".env.local").read_text().splitlines():
    if line.startswith("OPENROUTER_API_KEY="):
        KEY = line.split("=", 1)[1].strip().strip('"').strip("'")
        break

CHAT_URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "openai/gpt-4o"

PREDICATES = [
    "birthPlace", "birthDate", "origin", "residence", "activeSince",
    "manager", "producer", "collaborator", "family", "stylePreference",
    "careerFact", "beef", "opinion", "relationship",
]
SUFFIXES = ["", "a", "e", "em", "ovi", "u", "y", "i", "ou", "eho", "ovi", "ů"]


def norm(s):
    return unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()


def decl_forms(name):
    words = norm(name).split()
    base = words[-1]
    out = {base + s for s in SUFFIXES}
    out.add(norm(name))
    return out


def load_people():
    ent = json.loads((ROOT / ".content-cache" / "entities.json").read_text())
    people = []
    for e in ent.values():
        if e.get("type") not in ("artist", "producer", "collective"):
            continue
        t = e.get("title", "")
        if not t or len(norm(t)) < 3:
            continue
        people.append({"id": e["id"], "title": t, "forms": decl_forms(t)})
    return people


def find_mentions(segments, people):
    """Vrátí [(entity, segment_start, matched_form), ...]."""
    mentions = []
    for s in segments:
        t = re.sub(r"\s+", " ", norm(s.get("text", "")))
        for p in people:
            for f in p["forms"]:
                if len(f) < 4:
                    continue
                if (" " in f and f in t) or (re.search(r"(?<![a-z0-9])" + re.escape(f) + r"(?![a-z0-9])", t)):
                    mentions.append((p, s["start"], f))
                    break  # jedna entita jednou za segment
    return mentions


def group_events(mentions, gap=25.0):
    """Sloučí zmínky stejné entity blízko sebe do jedné 'události'."""
    by_entity = {}
    for p, ts, f in mentions:
        by_entity.setdefault(p["id"], []).append((ts, f))
    events = []
    for eid, lst in by_entity.items():
        lst.sort()
        cur = [lst[0]]
        for ts, f in lst[1:]:
            if ts - cur[-1][0] < gap:
                cur.append((ts, f))
            else:
                events.append((eid, cur))
                cur = [(ts, f)]
        events.append((eid, cur))
    return events


def context_window(segments, ts, before=15.0, after=25.0):
    return [s for s in segments if ts - before <= s["start"] <= ts + after]


def extract_claim(entity_title, ctx_segments, speaker):
    seg_lines = "\n".join(f"[{s['start']:.1f}s] {s['text']}" for s in ctx_segments)
    prompt = (
        f"Rozhovor: moderátor klade otázky, řečník ({speaker}) odpovídá. Kontext obsahuje OBĚ. "
        f"Vytáhni JEN věcná fakta, která řečník SÁM tvrdí o \"{entity_title}\" (může být skloňovaně): "
        f"spolupráce, kdo komu dělal beat/produkci, vztahy, kariérní události, původ. "
        f"IGNORUJ otázky a premisy moderátora, názory ('má dobrý text') a pouhé zmínky ('byl tam'). "
        f"quote = doslovný úryvek z textu, what = co tvrdí (krátce).\n"
        f"JSON: [{{\"quote\":\"...\",\"what\":\"...\"}}]\n\n{seg_lines}"
    )
    body = json.dumps({
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.1,
    }).encode()
    req = urllib.request.Request(CHAT_URL, data=body, headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            d = json.loads(r.read().decode("utf-8", errors="ignore"))
        return d["choices"][0]["message"]["content"]
    except Exception as e:
        print(f"    ⚠️ OpenRouter chyba: {e}")
        return None


def fuzzy_in_text(quote, full_text):
    q = re.sub(r"\s+", " ", norm(quote)).strip()
    t = re.sub(r"\s+", " ", norm(full_text)).strip()
    return bool(q) and q in t


def map_predicate(what):
    """Klíčové mapování 'what' → predikát (deterministické, bez LLM)."""
    w = norm(what)
    if any(k in w for k in ["spoluprac", "spolupracoval", "feat", "spolu", "nahráli", "nahrali", "udělali", "udelali", "dělal", "delal"]):
        return "collaborator"
    if any(k in w for k in ["beat", "produk", "producent", "vyrobil", "dělal beat"]):
        return "producer"
    if any(k in w for k in ["brácha", "bracha", "bratr", "máma", "mama", "táta", "tata", "matka", "otec", "rodin", "sestra", "brat"]):
        return "family"
    if any(k in w for k in ["narodil", "pochaz", "puvod", "původ", "odkud", "rodna", "rozen", "narozen"]):
        return "origin"
    if any(k in w for k in ["manažer", "manazer", "manager", "manažera"]):
        return "manager"
    if any(k in w for k in ["beef", "neshod", "hadal", "hádal", "rozhadal", "rozhádal", "nenavid", "nenávid"]):
        return "beef"
    if any(k in w for k in ["album", "deska", "klip", "vydal", "vydali", "tour", "koncert", "arena", "nahrál", "nahral"]):
        return "careerFact"
    return "careerFact"


def slugify(s):
    s = norm(s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:60]


def main():
    slug = None
    if "--only-slug" in sys.argv:
        slug = sys.argv[sys.argv.index("--only-slug") + 1]
    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_") and (d / "transcript.json").exists())
    if slug:
        dirs = [d for d in dirs if slug in d.name]

    people = load_people()
    print(f"{len(people)} lidí, dvouprůchodová extrakce\n")

    for d in dirs:
        meta = json.loads((d / "meta.json").read_text())
        title = meta.get("title", d.name)[:50]
        speaker = (meta.get("interviewee") or [meta.get("title")])[0] if False else None
        data = json.loads((d / "transcript.json").read_text())
        segs = data.get("segments", [])
        # speaker = interviewee (z relations)
        rel = json.loads((d / "relations.json").read_text()) if (d / "relations.json").exists() else {}
        interviewee_ids = rel.get("interviewee", [])
        ent_cache = json.loads((ROOT / ".content-cache" / "entities.json").read_text())
        speaker = ent_cache.get(interviewee_ids[0], {}).get("title", "interpret") if interviewee_ids else "interpret"

        full_text = "\n".join(s["text"] for s in segs)
        mentions = find_mentions(segs, people)
        # vyřaď zmínku samotného řečníka (sebe) — nechceme "mluví o sobě"
        mentions = [m for m in mentions if m[0]["id"] not in interviewee_ids]
        events = group_events(mentions)

        print(f"  → {title} ({len(events)} zmínek/entit)")
        all_claims = []
        for eid, ev in events:
            p = next(x for x in people if x["id"] == eid)
            ts = ev[0][0]
            ctx = context_window(segs, ts)
            resp = extract_claim(p["title"], ctx, speaker)
            if not resp:
                continue
            m = re.search(r"\[[\s\S]*\]", resp)
            if m:
                resp = m.group(0)
            try:
                claims = json.loads(resp)
            except Exception:
                continue
            for c in claims:
                if fuzzy_in_text(c.get("quote", ""), full_text):
                    c["subject"] = p["title"]
                    c["subjectId"] = p["id"]
                    c["timestamp"] = ts
                    all_claims.append(c)

        # dedupe + výpis + zápis
        seen = set()
        out = []
        for c in all_claims:
            k = c.get("quote", "")
            if k in seen:
                continue
            seen.add(k)
            c["predicate"] = map_predicate(c.get("what", ""))
            out.append(c)
        print(f"  ✓ {len(out)} claimů:")
        for c in sorted(out, key=lambda x: x.get("timestamp", 0)):
            print(f"    [{c.get('timestamp','?')}s] {c.get('predicate','?'):12s} {c.get('subject','?'):14s} | \"{c.get('quote','')[:50]}\"")

        if "--write" in sys.argv and out:
            speaker_id = interviewee_ids[0] if interviewee_ids else None
            pub = meta.get("publishedAt", "")
            for i, c in enumerate(out):
                slug = slugify(f"{c.get('predicate')}-{c.get('subject','')}-{i}")
                cid = f"claim_{slug}"
                cm = {
                    "id": cid, "type": "claim", "slug": slug,
                    "title": (c.get("value") or c.get("what") or c.get("quote", ""))[:80],
                    "description": c.get("what", ""),
                    "quote": c.get("quote", ""),
                    "value": c.get("what", ""),
                    "predicate": c.get("predicate", ""),
                    "timestamp": c.get("timestamp"),
                    "publishedAt": pub,
                    "verification": "claim",
                }
                cr = {"about": [c["subjectId"]] if c.get("subjectId") else [],
                      "saidBy": [speaker_id] if speaker_id else [],
                      "sourcedFrom": [d.name]}
                cdir = ENT / cid
                cdir.mkdir(parents=True, exist_ok=True)
                (cdir / "meta.json").write_text(json.dumps(cm, ensure_ascii=False, indent=2) + "\n")
                (cdir / "relations.json").write_text(json.dumps(cr, ensure_ascii=False, indent=2) + "\n")
                (cdir / "entity.mdx").write_text(
                    f"## Tvrzení\n\n„{c.get('quote','')}\" — {c.get('what','')}\n\nZdroj: [{meta.get('title','')}](/rozhovory/{meta.get('slug','')}) @ {int(c.get('timestamp',0))}s\n"
                )
            print(f"  ✍️ zapsáno {len(out)} claim entit")

    print("\nHotovo.")


if __name__ == "__main__":
    main()
