#!/usr/bin/env python3
"""
Normalizace jmen interpretů v transkriptech (ASR chyby → kanonická jména).

Dvě vrstvy:
  1. Deterministická (bezpečná): exact match kanonických jmen + kurátorovaných
     aliasů (scripts/artist-aliases.json — přezdívky i známé ASR chyby jako
     Izo/Iza/Izomandias → Yzomandias). ŽÁDNÝ fuzzy (dělal falešné pozitiva).
  2. LLM (Ollama, --llm): najde NEZNÁMÉ nesrovnalosti — dostane seznam
     kanonických jmen + text, vrátí opravy. Prioritní zdroj na neznámé varianty.

Idempotentní. Dry-run defaultně jen reportuje.

Použití:
  python3 scripts/normalize-artist-names.py --dry-run
  python3 scripts/normalize-artist-names.py --write
  python3 scripts/normalize-artist-names.py --llm --write
  python3 scripts/normalize-artist-names.py --only-slug <slug> --write
"""
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
ALIAS_FILE = ROOT / "scripts" / "artist-aliases.json"

WRITE = "--write" in sys.argv
LLM = "--llm" in sys.argv
DRY = "--dry-run" in sys.argv or not WRITE

OLLAMA_URL = "http://localhost:11434/v1/chat/completions"
OLLAMA_MODEL = "deepseek-v4.1-flash:1214-cloud"

SUFFIXES = ["", "a", "e", "em", "ovi", "u", "y", "i", "ou", "eho", "ů"]
# Jména, která jsou běžná slova → NEdotýkat se (falešné pozitivy)
AMBIGUOUS = {
    "nase vec", "vec", "charakter", "idea", "rest", "pain", "supa",
    "momo", "indy", "puerto", "smack", "kali", "ego", "dame", "decky",
    "cole", "rico", "porsche", "gey", "zoot", "sheen", "dope", "barracuda",
}


def norm(s):
    return unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()


def decl_forms(name):
    words = norm(name).split()
    base = words[-1]
    return {base + s for s in SUFFIXES} | {norm(name)}


def build_exact_map():
    """forma (normalizovaná) → kanonické jméno. Jen exact match, bez deklinačních tvarů
    (ty dělají falešné pozitiva na krátkých jménech typu 'Pil C'→'ceho')."""
    ent = json.loads((ROOT / ".content-cache" / "entities.json").read_text())
    aliases = json.loads(ALIAS_FILE.read_text()) if ALIAS_FILE.exists() else {}

    exact = {}
    for e in ent.values():
        if e.get("type") not in ("artist", "producer", "collective"):
            continue
        title = e.get("title", "")
        nt = norm(title)
        if not title or len(nt) < 4 or nt in AMBIGUOUS:
            continue
        if " " not in nt:  # jednoslovná jména → exact na celé jméno
            exact.setdefault(nt, title)
        # aliasy (jen jednoznačné, z configu)
        for al in aliases.get(title, []):
            na = norm(al)
            if na and len(na) >= 4:
                exact.setdefault(na, title)
    return exact


def normalize_text(text, exact):
    ntext = norm(text)
    out = []
    last = 0
    for m in re.finditer(r"[a-z0-9]+", ntext):
        word = m.group(0)
        canon = exact.get(word)
        if canon is None:
            continue
        out.append(text[last:m.start()])
        out.append(canon)
        last = m.end()
    out.append(text[last:])
    return "".join(out)


def llm_find_corrections(text, names):
    """LLM (Ollama) najde neznámé varianty → vrátí [(wrong, right), ...]."""
    import urllib.request
    prompt = (
        "Jsi korektor přepisu českého/slovenského rapového rozhovoru. "
        "Níže je seznam KANONICKÝCH jmen interpretů. V TEXTU najdi slova, která "
        "jsou zkomoleným/zmateným přepisem některého z těchto jmen (ASR chyby, "
        "fonetické varianty, přezdívky jako 'Yzo'/'Yza' pro Yzomandias). "
        "NEOPRAVUJ nic jiného. Vrať JEN JSON pole oprav:\n"
        '[{"wrong":"<slovo v textu>","right":"<kanonické jméno>"}]\n'
        "Pokud žádná oprava není, vrať [].\n\n"
        f"KANONICKÁ JMÉNA: {names}\n\nTEXT:\n{text}"
    )
    body = json.dumps({
        "model": OLLAMA_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.0,
    }).encode()
    try:
        req = urllib.request.Request(OLLAMA_URL, data=body, headers={"Content-Type": "application/json"})
        import urllib.request as _u
        with _u.urlopen(req, timeout=180) as r:
            d = json.loads(r.read().decode("utf-8", errors="ignore"))
        content = d["choices"][0]["message"]["content"]
        # vytáhni JSON pole
        m = re.search(r"\[.*\]", content, re.DOTALL)
        if not m:
            return []
        arr = json.loads(m.group(0))
        return [(c["wrong"], c["right"]) for c in arr if isinstance(c, dict)]
    except Exception as e:
        print(f"    ⚠️ Ollama LLM chyba: {e}")
        return []


def apply_corrections(text, corrections):
    for wrong, right in corrections:
        text = re.sub(r"(?<![a-zA-Z0-9])" + re.escape(wrong) + r"(?![a-zA-Z0-9])", right, text)
    return text


def main():
    exact = build_exact_map()
    names = sorted(set(exact.values()))
    print(f"{len(names)} kanonických jmen, {len(exact)} forem" + (" | LLM ON" if LLM else ""))

    dirs = sorted(d for d in ENT.iterdir() if d.name.startswith("interview_") and (d / "transcript.json").exists())
    if "--only-slug" in sys.argv:
        slug = sys.argv[sys.argv.index("--only-slug") + 1]
        dirs = [d for d in dirs if slug in d.name]
    if "--limit" in sys.argv:
        dirs = dirs[: int(sys.argv[sys.argv.index("--limit") + 1])]

    total = 0
    for d in dirs:
        t = d / "transcript.json"
        data = json.loads(t.read_text())
        changed = 0
        for s in data.get("segments", []):
            txt = s.get("text", "")
            if not txt:
                continue
            new = normalize_text(txt, exact)
            if LLM:
                corr = llm_find_corrections(new, names)
                if corr:
                    new = apply_corrections(new, corr)
            if new != txt:
                s["text"] = new
                changed += 1
        if changed:
            total += changed
            if WRITE:
                t.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
            print(f"  {'✍️ ' if WRITE else '🔎 '}{d.name}: {changed} segmentů")
    print(f"\nCelkem segmentů s opravou: {total}" + (" (zapsáno)" if WRITE else " (dry-run)"))


if __name__ == "__main__":
    main()
