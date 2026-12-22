"""Static triage only. Never fetch, import or print source data."""
from pathlib import Path
import re
import subprocess

rules = {
    'files': r'write(File|_text|_bytes|Stream)|appendFile|rename|unlink|copyFile|shutil\.|rmSync|open\([^\n]*[\'"][wax]|\.save\(|\.write\(',
    'database': r'INSERT\s+INTO|UPDATE\s+sentinel|DELETE FROM|CREATE TABLE|\.commit\(',
    'remote': r'\b(POST|PUT|DELETE|PATCH)\b|\.post\(|\.patch\(',
    'delegate': r'subprocess|execSync|spawnSync|git (commit|push)|workflow_dispatch',
    'collection': r'44rap|rap.?monitor|base44|rapmonitor',
}
paths = subprocess.check_output(['git','ls-files','-z']).decode().split('\0')
for path in sorted(filter(None, paths)):
    p = Path(path)
    if p.parts[0] in ('content','public','raw-data') or path.startswith('scripts/freeze/'):
        continue
    if p.suffix not in ('.py','.ts','.tsx','.js','.mjs','.sh','.sql','.yml','.cjs'):
        continue
    data = p.read_text(errors='replace')
    flags = [label for label,pat in rules.items() if re.search(pat, data, re.I)]
    if flags or path.startswith('scripts/'):
        print('ENTRY',path,','.join(flags) or 'manual-review')
# Count folders with explicit provenance hints. A mention alone is not proof.
hits = set()
for p in Path('content/entities').rglob('*'):
    if p.suffix in ('.json','.mdx') and p.is_file():
        if re.search(r'44rap|rap[-_ ]?monitor|base44', p.read_text(errors='replace'), re.I):
            hits.add(p.relative_to('content/entities').parts[0])
print('Collector mention candidates:',len(hits))
