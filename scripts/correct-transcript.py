#!/usr/bin/env python3
"""
Korekce transkriptů (ASR/whisper chyby) — tři vrstvy:

  1. Jména interpretů (scripts/artist-aliases.json + kanonická jména, exact match).
  2. Obecný korekční slovník (scripts/asr-corrections.json) — jednoznačné fráze/slova.
  3. LLM (Ollama) — kontextová korekce: spolykané slabiky, nesmyslná slova,
     zkomolená jména, anglické termíny. Hlavní vrstva na neznámé chyby.

Idempotentní. Dry-run defaultně reportuje.

Použití:
  python3 scripts/correct-transcript.py --dry-run
  python3 scripts/correct-transcript.py --write
  python3 scripts/correct-transcript.py --llm --write
  python3 scripts/correct-transcript.py --only-slug <slug> --write
"""
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "content" / "entities"
ALIAS_FILE = ROOT / "scripts" / "artist-aliases.json"
CORR_FILE = ROOT / "scripts" / "asr-corrections.json"

WRITE = "--write" in sys.argv
LLM = "--llm" in sys.argv

OLLAMA_URL = "http://localhost:11434/v1/chat/completions"
OLLAMA_MODEL = "deepseek-v4.1-flash:1214-cloud"

AMBIGUOUS = {
    "nase vec", "vec", "charakter", "idea", "rest", "pain", "supa",
    "momo", "indy", "puerto", "smack", "kali", "ego", "dame", "decky",
    "cole", "rico", "porsche", "gey", "zoot", "sheen", "dope", "barracuda",
}


def norm(s):
    return unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()


def load_artist_map():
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
        if " " not in nt:
            exact.setdefault(nt, title)
        for al in aliases.get(title, []):
            na = norm(al)
            if na and len(na) >= 4:
                exact.setdefault(na, title)
    return exact


def load_corrections():
    if not CORR_FILE.exists():
        return {}, {}
    d = json.loads(CORR_FILE.read_text())
    phrases = {norm(k): v for k, v in d.get("phrases", {}).items()}
    words = {norm(k): v for k, v in d.get("words", {}).items()}
    return phrases, words


def apply_artist_names(text, exact):
    ntext = norm(text)
    out, last = [], 0
    for m in re.finditer(r"[a-z0-9]+", ntext):
        canon = exact.get(m.group(0))
        if canon is None:
            continue
        out.append(text[last:m.start()])
        out.append(canon)
        last = m.end()
    out.append(text[last:])
    return "".join(out)


def apply_dict(text, phrases, words):
    # fráze (celá sousloví) — case-insensitive na normalizovaném, náhrada na originálu
    if phrases:
        ntext = norm(text)
        out, last = [], 0
        for k in sorted(phrases, key=len, reverse=True):
            pass
        # jednoduchý průchod: náhrada přes normalizovaný text + span-map
        for k, v in phrases.items():
            idx = 0
            while True:
                i = ntext.find(k, idx)
                if i == -1:
                    break
                text = text[:i] + v + text[i + len(k):]
                # přepočítat normalizovaný text
                ntext = norm(text)
                idx = i + len(v)
    # slova — word-boundary
    if words:
        for k, v in sorted(words.items(), key=len, reverse=True):
            text = re.sub(r"(?<![a-z0-9])" + re.escape(k) + r"(?![a-z0-9])", v, text, flags=re.IGNORECASE)
    return text


def llm_correct(text, names, examples):
    """Ollama — obecná kontextová korekce, vrátí [(wrong, right), ...]."""
    prompt = (
        "Jsi korektor českého/slovenského rapového přepisu (výstup z whisper ASR). "
        "Najdi a oprav chyby přepisu:\n"
        "- zkomolená jména interpretů (viz seznam kanonických jmen)\n"
        "- spolykané slabiky/prefixy (např. 'dával' místo 'vydával') — opravuj do GRAMATICKY SPRÁVNÉHO tvaru s ohledem na rod/pád podstatného jména (např. 'vydával ten Timber Lake Trap', NE 'vydávalo')\n"
        "- nesmyslná slova ve větách, která ruší smysl\n"
        "- chybně rozpoznaná anglická slova (feat, track, beat, EP…)\n"
        "NEOPRAVUJ slang, hovorovou řeč ani gramatiku řečníka. Měň JEN evidentní chyby ASR, a to do správného českého/slovenského tvaru.\n"
        "Vrať JEN JSON pole oprav: [{\"wrong\":\"<přesné znění v textu>\",\"right\":\"<oprava>\"}]\n"
        "Pokud nic, vrať [].\n\n"
        f"KANONICKÁ JMÉNA: {names}\n"
        f"PŘÍKLADY ZNÁMÝCH CHYB: {examples}\n\n"
        f"TEXT:\n{text}"
    )
    body = json.dumps({
        "model": OLLAMA_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.0,
    }).encode()
    try:
        req = urllib.request.Request(OLLAMA_URL, data=body, headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=180) as r:
            d = json.loads(r.read().decode("utf-8", errors="ignore"))
        content = d["choices"][0]["message"]["content"]
        m = re.search(r"\[.*\]", content, re.DOTALL)
        if not m:
            return []
        arr = json.loads(m.group(0))
        return [(c["wrong"], c["right"]) for c in arr if isinstance(c, dict) and c.get("wrong")]
    except Exception as e:
        print(f"    ⚠️ Ollama LLM chyba: {e}")
        return []


def apply_llm(text, corrections):
    for wrong, right in corrections:
        text = re.sub(r"(?<![a-zA-Z0-9])" + re.escape(wrong) + r"(?![a-zA-Z0-9])", right, text)
    return text


def now():
    import datetime
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def tag_transcript(data, layers):
    """Přidá/aktualizuje metadata o zpracování (model/fáze/verze)."""
    meta = data.setdefault("_meta", {})
    meta["pipeline"] = "transcribe-smart"
    meta.setdefault("asrModel", "openai/whisper-large-v3-turbo")
    meta.setdefault("refineModel", "openai/gpt-4o-transcribe")
    meta.setdefault("diarization", "assemblyai")
    corr = meta.setdefault("corrections", [])
    for l in layers:
        if l not in corr:
            corr.append(l)
    meta["version"] = meta.get("version", 0) + 1
    meta["updatedAt"] = now()
    meta.setdefault("createdAt", now())
    return data


def main():
    exact = load_artist_map()
    phrases, words = load_corrections()
    names = sorted(set(exact.values()))
    examples = json.dumps({k: v for k, v in list(phrases.items()) + list(words.items())}, ensure_ascii=False)
    print(f"{len(names)} jmen, {len(phrases)} frází, {len(words)} slov ve slovníku" + (" | LLM ON" if LLM else ""))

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
        segs = data.get("segments", [])
        before = json.dumps([s.get("text", "") for s in segs], ensure_ascii=False)
        # 1. Deterministická vrstva (jména + slovník) — per segment, rychlé
        for s in segs:
            txt = s.get("text", "")
            if not txt:
                continue
            s["text"] = apply_dict(apply_artist_names(txt, exact), phrases, words)
        # 2. LLM pass — na chunky (NE per segment, jinak tisíce callů)
        if LLM:
            corrections = []
            chunk = ""
            for s in segs:
                t_ = s.get("text", "")
                if not t_:
                    continue
                if len(chunk) + len(t_) > 16000 and chunk:
                    corrections += llm_correct(chunk, names, examples)
                    chunk = t_
                else:
                    chunk += "\n" + t_
            if chunk:
                corrections += llm_correct(chunk, names, examples)
            if corrections:
                for s in segs:
                    s["text"] = apply_llm(s.get("text", ""), corrections)
        # 3. Spočítat změny
        after = json.dumps([s.get("text", "") for s in segs], ensure_ascii=False)
        if after != before:
            changed = sum(1 for s in segs if s.get("text", ""))
            total += changed
            if WRITE:
                layers = ["artist-aliases", "asr-dictionary"] + (["ollama:" + OLLAMA_MODEL] if LLM else [])
                tag_transcript(data, layers)
                t.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
            print(f"  {'✍️ ' if WRITE else '🔎 '}{d.name}: {changed} segmentů")
    print(f"\nCelkem segmentů s opravou: {total}" + (" (zapsáno)" if WRITE else " (dry-run)"))


if __name__ == "__main__":
    main()
