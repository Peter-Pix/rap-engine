#!/usr/bin/env bash
# Přepíše všechny interview bez transcript.json.
# Krok 1: auto-titulky (yt-dlp SRT) — zdarma, kde existují.
# Krok 2: chytrý dvouprůchod (lokální whisper + gpt-4o refine) — na zbytek.
# Idempotentní — přeskakuje, co už transcript.json má.
#
# Použití:  bash scripts/transcribe-all.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== [1/2] auto-titulky =="
python3 scripts/ingest-transcripts.py --write

echo ""
echo "== [2/2] chytrý dvouprůchod (whisper + gpt-4o) =="
python3 scripts/transcribe-smart.py

echo ""
echo "== hotovo: transcript.json pro $(find content/entities -name transcript.json | wc -l | tr -d ' ') rozhovorů =="
