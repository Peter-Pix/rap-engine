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
    if line.startswith("OLLAMA_API_KEY="):
        KEY = line.split("=", 1)[1].strip().strip('"').strip("'")
        break

# Textový LLM jede přes Ollamu (OpenRouter jen na audio transkripty).
CHAT_URL = "http://localhost:11434/v1/chat/completions"
MODEL = "deepseek-v4.1-flash:1214-cloud"

SUFFIXES = ["", "a", "e", "em", "ovi", "u", "y", "i", "ou", "eho", "ovi", "ů"]


def norm(s):
    return unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()


def decl_forms(name):
    words = norm(name).split()
    base = words[-1]
    out = {base + s for s in SUFFIXES}
    out.add(norm(name))
    return out


# Jména, která jsou zároveň běžná slova/fráze → falešné pozitivy v matcheru.
# (kolektiv "Naše Věc" = "naše věc", "Vec" = věc, "Rest" = zbytek, ...)
AMBIGUOUS_NAMES = {
    "nase vec", "vec", "charakter", "idea", "rest", "pain", "supa",
    "momo", "indy", "puerto", "smack", "kali", "ego",
}


def load_people():
    ent = json.loads((ROOT / ".content-cache" / "entities.json").read_text())
    people = []
    for e in ent.values():
        if e.get("type") not in ("artist", "producer", "collective"):
            continue
        t = e.get("title", "")
        nt = norm(t)
        if not t or len(nt) < 3:
            continue
        if nt in AMBIGUOUS_NAMES:
            continue  # běžná fráze → přeskočit (falešné pozitivy)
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


def context_window(segments, ts, before=30.0, after=40.0):
    return [s for s in segments if ts - before <= s["start"] <= ts + after]


def load_diarization(d):
    """Vrátí dict {start_segmentu: 'moderator'|'recnik'} z diarization.json (pokud existuje)."""
    p = d / "diarization.json"
    if not p.exists():
        return None
    data = json.loads(p.read_text())
    role = data.get("speakers", {})
    m = {}
    for s in data.get("segments", []):
        m[s["start"]] = role.get(s.get("speaker"), "?")
    return m


FIRST_PERSON = ["pre mna", "narodil som", "moj album", "moje album", "moj beat", "moja mama", "moj brat", "moja kariera", "ja som", "som z"]


def override_first_person(speaker_map, segments):
    """Hraniční oprava: segment označený 'moderator', ale s první osobou řečníka → 'recnik'."""
    if not speaker_map:
        return speaker_map
    for s in segments:
        if speaker_map.get(s["start"]) == "moderator":
            t = norm(s["text"])
            if any(fp in t for fp in FIRST_PERSON):
                speaker_map[s["start"]] = "recnik"
    return speaker_map


def speaker_evidence_at(ts, speaker_map, segs, speaker_title):
    """Doloží mluvčího výroku. Bez diarizace nebo při roli moderátora → unverified.

    Pravidlo integrity: claim se nesmí připsat hostovi jen proto, že je prvním
    interviewovaným. Moderátorovu otázku nelze vydat za tvrzení hosta.
    """
    if ts is None:
        return {"method": "unverified", "verified": False, "speaker": speaker_title}
    seg = None
    for s in segs:
        if s.get("start", 0) <= ts:
            seg = s
        else:
            break
    if not seg or not speaker_map:
        return {"method": "unverified", "verified": False, "speaker": speaker_title}
    role = speaker_map.get(seg.get("start"), "?")
    verified = role == "recnik"
    return {"method": "diarization", "verified": verified, "speaker": speaker_title, "role": role}


def quote_timestamp(quote, segs):
    """Najde začátek segmentu, který doslova obsahuje citaci. None = nenalezeno."""
    q = re.sub(r"\s+", " ", norm(quote or "")).strip()
    if not q:
        return None
    for s in segs:
        t = re.sub(r"\s+", " ", norm(s.get("text", ""))).strip()
        if q in t:
            return s.get("start")
    return None


def extract_claim(entity_title, ctx_segments, speaker, speaker_map):
    lines = []
    for s in ctx_segments:
        role = (speaker_map or {}).get(s["start"], "?")
        lbl = {"moderator": "MODERÁTOR", "recnik": "ŘEČNÍK"}.get(role, role.upper())
        lines.append(f"[{lbl}] {s['text']}")
    seg_lines = "\n".join(lines)
    prompt = (
        f"Jsi editor databáze českého rapu. Z kontextu rozhovoru vytáhni JEN cenná, ověřitelná fakta, která ŘEČNÍK (={speaker}) tvrdí o \"{entity_title}\" (může být skloňovaně).\n"
        f"CENNÉ = JEN tyto kategorie:\n"
        f"- producent/beat: kdo komu dělal beat\n"
        f"- feat/spolupráce: kdo s kým a na čem\n"
        f"- label: kdo v jakém labelu, kdy přišel/odešel\n"
        f"- beef/konflikt: s kým a proč\n"
        f"- kariérní milník: konkrétní album/rok/smlouva/zlom\n"
        f"NEPATŘÍ SEM (vrať prázdné pole [], pokud tam nic cenného není):\n"
        f"- triviality ('poslouchal jsem X', 'pustil si X o půlnoci', 'znám X', 'líbí se mi X')\n"
        f"- názory, hodnocení, obecné řeči, koníčky, věci nesouvisející s rapem\n"
        f"quote = doslovný úryvek (krátký), what = shrnutí jednou větou.\n"
        f"JSON: [{{\"quote\":\"...\",\"what\":\"...\"}}]\n\nKONTEXT:\n{seg_lines}"
    )
    body = json.dumps({
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.1,
    }).encode()
    req = urllib.request.Request(CHAT_URL, data=body, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            d = json.loads(r.read().decode("utf-8", errors="ignore"))
        return d["choices"][0]["message"]["content"]
    except Exception as e:
        print(f"    ⚠️ Ollama chyba: {e}")
        return None


def extract_self_claims(d, speaker, speaker_map):
    """Jeden LLM call: fakta, která řečník říká o SOBĚ (věk, původ, kdy začal, jak dlouho dělá)."""
    data = json.loads((d / "transcript.json").read_text())
    segs = data["segments"]
    rec = [s for s in segs if (speaker_map or {}).get(s["start"]) == "recnik"]
    if not rec:
        rec = segs
    used = 0
    sel = []
    for s in rec:
        if used + len(s["text"]) > 40000:
            break
        sel.append(s)
        used += len(s["text"])
    lines = "\n".join(s["text"] for s in sel)
    prompt = (
        f"Tohle jsou pasáže, kde mluví řečník ({speaker}). Vytáhni MAXIMÁLNĚ 15 faktů, která řečník říká O SOBĚ a která jsou CENNÁ pro databázi rapu:\n"
        f"- věk, odkud je (město/země), kdy začal rapovat\n"
        f"- kariérní milníky: konkrétní alba/desky, roky, labely, smlouvy\n"
        f"- beefy/konflikty: s kým a proč\n"
        f"- producenti/featy: kdo s ním dělal beat nebo feat\n"
        f"NEVYTÁHNUJ: historky, názory, koníčky (box, TikTok), tým, manažery, triviality ('poslouchal X', 'líbí se mi').\n"
        f"Pokud nic cenného, vrať []. quote = doslovný úryvek (krátký), what = shrnutí jednou větou.\n"
        f"JSON: [{{\"quote\":\"...\",\"what\":\"...\"}}]\n\n{lines}"
    )
    body = json.dumps({"model": MODEL, "messages": [{"role": "user", "content": prompt}], "temperature": 0.1}).encode()
    req = urllib.request.Request(CHAT_URL, data=body, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            d2 = json.loads(r.read().decode("utf-8", errors="ignore"))
        return d2["choices"][0]["message"]["content"]
    except Exception as e:
        print(f"    ⚠️ self-claims Ollama chyba: {e}")
        return None


def fuzzy_in_text(quote, full_text):
    q = re.sub(r"\s+", " ", norm(quote)).strip()
    t = re.sub(r"\s+", " ", norm(full_text)).strip()
    return bool(q) and q in t


# Trivia — tvrzení o vkusu/poslechu, NE fakta (zahodit)
TRIVIA_WORDS = [
    "poslouchal", "posloucham", "poslechl", "pustil", "pustim",
    "libi", "mam rad", "obliben", "nejoblibenejsi",
]


def is_trivia(what):
    w = norm(what or "")
    return any(k in w for k in TRIVIA_WORDS)


def map_predicate(what):
    """Klíčové mapování 'what' → predikát (deterministické, bez LLM)."""
    w = norm(what)
    if "je mi" in w or "mi je" in w:
        return "age"
    if any(k in w for k in ["zacal", "začal", "venuje", "věnuje", "profesionalne", "profesionálně", "na scene", "na scéně"]):
        return "activeSince"
    if any(k in w for k in ["spoluprac", "spolupracoval", "feat", "spolu", "nahráli", "nahrali", "udělali", "udelali", "dělal", "delal"]):
        return "collaborator"
    if any(k in w for k in ["beat", "produk", "producent", "vyrobil", "dělal beat"]):
        return "producer"
    # Pozn.: "brat" (brácha slang) vynecháno — substring match by chytal
    # "Bratislava" → false "family" (viz Gleb koncert claims). "bratr"/"brácha" stačí.
    if any(k in w for k in ["brácha", "bracha", "bratr", "máma", "mama", "táta", "tata", "matka", "otec", "rodin", "sestra"]):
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


def infer_temporal(what, predicate, year):
    """Odvozuje rok z temporálního claimu + roku nahrání interview."""
    if not year:
        return None
    nums = re.findall(r"\d{1,2}", what or "")
    if not nums:
        return None
    n = int(nums[0])
    if predicate == "age" and 10 <= n <= 70:
        return {"birthYear": year - n, "uncertainty": "±1 rok"}
    if predicate == "activeSince" and 1 <= n <= 50:
        return {"activeSince": year - n, "uncertainty": "±1 rok"}
    return None


def slugify(s):
    s = norm(s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:60].rstrip("-")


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
        data = json.loads((d / "transcript.json").read_text())
        segs = data.get("segments", [])
        # speaker = interviewee (z relations)
        rel = json.loads((d / "relations.json").read_text()) if (d / "relations.json").exists() else {}
        interviewee_ids = rel.get("interviewee", [])
        ent_cache = json.loads((ROOT / ".content-cache" / "entities.json").read_text())
        speaker = ent_cache.get(interviewee_ids[0], {}).get("title", "interpret") if interviewee_ids else "interpret"

        full_text = "\n".join(s["text"] for s in segs)
        speaker_map = override_first_person(load_diarization(d), segs)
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
            resp = extract_claim(p["title"], ctx, speaker, speaker_map)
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
                if is_trivia(c.get("what", "")):
                    continue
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
            year = int(pub[:4]) if pub and len(pub) >= 4 else None
            for i, c in enumerate(out):
                slug = slugify(f"{speaker}-{c.get('predicate')}-{c.get('subject','')}-{i}")
                cid = f"claim_{slug}"
                inferred = infer_temporal(c.get("what", ""), c.get("predicate", ""), year)
                ts = c.get("timestamp")
                ev = speaker_evidence_at(ts, speaker_map, segs, speaker)
                status = "approved" if ev["verified"] else "needs_review"
                cm = {
                    "id": cid, "type": "claim", "slug": slug,
                    "title": (c.get("value") or c.get("what") or c.get("quote", ""))[:80],
                    "description": c.get("what", ""),
                    "quote": c.get("quote", ""),
                    "value": c.get("what", ""),
                    "predicate": c.get("predicate", ""),
                    "inferred": inferred,
                    "timestamp": ts,
                    "publishedAt": pub,
                    "verification": "claim",
                    "status": status,
                    "speakerEvidence": ev,
                }
                cr = {"about": [c["subjectId"]] if c.get("subjectId") else [],
                      "saidBy": [speaker_id] if ev["verified"] else [],
                      "sourcedFrom": [d.name]}
                cdir = ENT / cid
                cdir.mkdir(parents=True, exist_ok=True)
                (cdir / "meta.json").write_text(json.dumps(cm, ensure_ascii=False, indent=2) + "\n")
                (cdir / "relations.json").write_text(json.dumps(cr, ensure_ascii=False, indent=2) + "\n")
                (cdir / "entity.mdx").write_text(
                    f"## Tvrzení\n\n„{c.get('quote','')}\" — {c.get('what','')}\n\nZdroj: [{meta.get('title','')}](/rozhovory/{meta.get('slug','')}) @ {int(ts) if isinstance(ts,(int,float)) else '?'}s\n"
                )
            print(f"  ✍️ zapsáno {len(out)} claim entit (approved: {sum(1 for c in out if speaker_evidence_at(c.get('timestamp'), speaker_map, segs, speaker)['verified'])})")

        # ── Self-claims (věk/původ/kdy začal) — o samotném řečníkovi ──
        if "--write" in sys.argv:
            speaker_id = interviewee_ids[0] if interviewee_ids else None
            pub = meta.get("publishedAt", "")
            year = int(pub[:4]) if pub and len(pub) >= 4 else None
            resp = extract_self_claims(d, speaker, speaker_map)
            if resp:
                m = re.search(r"\[[\s\S]*\]", resp)
                if m:
                    resp = m.group(0)
                try:
                    self_claims = json.loads(resp)
                except Exception:
                    self_claims = []
                written = 0
                for c in self_claims[:15]:  # tvrdý strop
                    if is_trivia(c.get("what", "")):
                        continue
                    if not fuzzy_in_text(c.get("quote", ""), full_text):
                        continue
                    pred = map_predicate(c.get("what", ""))
                    inferred = infer_temporal(c.get("what", ""), pred, year)
                    ts = quote_timestamp(c.get("quote", ""), segs)
                    ev = speaker_evidence_at(ts, speaker_map, segs, speaker)
                    status = "approved" if ev["verified"] else "needs_review"
                    slug = slugify(f"{speaker}-self-{pred}-{slugify(c.get('quote',''))[:30]}")
                    cid = f"claim_{slug}"
                    cm = {
                        "id": cid, "type": "claim", "slug": slug,
                        "title": c.get("what", "")[:80],
                        "description": c.get("what", ""),
                        "quote": c.get("quote", ""),
                        "value": c.get("what", ""),
                        "predicate": pred,
                        "inferred": inferred,
                        "timestamp": ts,
                        "publishedAt": pub,
                        "verification": "claim",
                        "status": status,
                        "speakerEvidence": ev,
                    }
                    cr = {"about": [speaker_id] if speaker_id else [],
                          "saidBy": [speaker_id] if ev["verified"] else [],
                          "sourcedFrom": [d.name]}
                    cdir = ENT / cid
                    cdir.mkdir(parents=True, exist_ok=True)
                    (cdir / "meta.json").write_text(json.dumps(cm, ensure_ascii=False, indent=2) + "\n")
                    (cdir / "relations.json").write_text(json.dumps(cr, ensure_ascii=False, indent=2) + "\n")
                    (cdir / "entity.mdx").write_text(f"## Tvrzení o sobě\n\n„{c.get('quote','')}\" — {c.get('what','')}\n")
                    written += 1
                print(f"  ✍️ self-claimů: {written} (věk/původ/kdy začal)")

    print("\nHotovo.")


if __name__ == "__main__":
    main()
