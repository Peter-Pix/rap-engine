#!/bin/sh
# Nainstaluje git hooky pro ochranu původního obsahu.
# Spouští se automaticky přes `npm install` (prepare script).
#
# DŮLEŽITÉ: na CI (Vercel) běží `npm install` PŘED `git clone`, takže tu žádný
# git repo není → `git rev-parse` failne a shodí CELÝ install (npm error 128).
# Proto: bez git repa tiše skončit — hooky jsou jen lokální vývojářská pomůcka.
if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "ℹ️  Nejsem v git repu (CI?) — přeskakuji instalaci hooků."
  exit 0
fi

set -e

HOOK_DIR="$(git rev-parse --git-dir)/hooks"
mkdir -p "$HOOK_DIR"

cat > "$HOOK_DIR/pre-commit" <<'HOOK'
#!/bin/sh
# Ochrana původního obsahu: zablokuj commit, pokud entita ztratí >30 % obsahu.
# Viz scripts/check-content-regression.ts a scripts/lib/content-guard.ts.
# Záměrný úbytek: CONTENT_REGRESSION_OK=1 git commit ...

# Compare the staged tree, including partially staged files, before legacy overrides.
tree=$(git write-tree) || exit 1
if [ "$(git rev-parse "$tree:src/lib/content/images.ts")" != "e23295a48e9848307eab92c7e6c573b73dfed660" ] ||
   [ "$(git rev-parse "$tree:content")" != "22bf4230200016c743daef207e593cad5fdb9d98" ] ||
   [ "$(git rev-parse "$tree:public/images")" != "b307b4879416916fd4299e3320b909c07e2b0b10" ]; then
  echo "Catalog freeze: staged catalog changes blocked." >&2
  exit 1
fi

if [ "$CONTENT_REGRESSION_OK" = "1" ]; then
  echo "⚠️  pre-commit: kontrola regrese obsahu PŘESKOČENA (CONTENT_REGRESSION_OK=1)"
  exit 0
fi

# 1) Kontrola regrese obsahu (>30 % úbytek = pravděpodobné přepsání ručního textu)
npx tsx scripts/check-content-regression.ts || {
  echo ""
  echo "❌ Commit zablokován: entita ztratila >30 % obsahu."
  echo "   Obnov soubor:  git checkout HEAD -- <cesta>"
  echo "   Nebo potvrď:   CONTENT_REGRESSION_OK=1 git commit ..."
  exit 1
}

# 2) Typecheck kritických skriptů — chytí změnu signatury sdílené funkce,
#    která by mohla skript potichu shodit na nebezpečný fallback (incident #2).
#    Přeskoč, když se žádný skript nezměnil.
if git diff --cached --name-only | grep -qE '^(scripts/|tsconfig\.scripts\.json)'; then
  npx tsc -p tsconfig.scripts.json || {
    echo ""
    echo "❌ Commit zablokován: typecheck skriptů selhal."
    echo "   Oprav typy, nebo (jen výjimečně) potvrď: CONTENT_REGRESSION_OK=1 git commit ..."
    exit 1
  }
fi
HOOK
chmod +x "$HOOK_DIR/pre-commit"
echo "✅ git hooky nainstalovány do $HOOK_DIR"
