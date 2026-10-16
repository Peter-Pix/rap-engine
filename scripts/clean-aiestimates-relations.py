#!/usr/bin/env python3
"""Fáze 3.0.1 — odstraní `aiEstimates` z relations.json (album/artist/collective).

Fáze 2.2.3 vyčistila aiEstimates jen u tracků. Zbylo 229 entit (129 artist,
98 album, 2 collective) s dangling refs na smazané mood_*/theme_* entity.
`aiEstimates` je mimo RelationsSchema (passthrough) → AI odhad, ne fakt.

Použití: python3 scripts/clean-aiestimates-relations.py [--write]
"""
import json,os,sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENT=os.path.join(ROOT,"content","entities")
WRITE="--write" in sys.argv
n=0; removed_refs=0
for d in sorted(os.listdir(ENT)):
    rp=f"{ENT}/{d}/relations.json"
    try: r=json.load(open(rp,encoding='utf-8'))
    except Exception: continue
    ae=r.get('aiEstimates')
    if not ae: continue
    removed_refs += len(ae.get('moods') or []) + len(ae.get('themes') or [])
    if WRITE:
        r.pop('aiEstimates',None)
        json.dump(r,open(rp,'w',encoding='utf-8'),indent=2,ensure_ascii=False); open(rp,'a').write('\n')
    n+=1
print(f"{'ZAPSÁNO' if WRITE else 'DRY'}: aiEstimates odstraněn z {n} entit, refs={removed_refs}")
