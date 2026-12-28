# Adds Bangla to src/lib/bn.ts: python scripts/bn-add.py < file with lines "English => বাংলা". What is there already stays.
import json, re, sys
p = 'src/lib/bn.ts'
s = open(p, encoding='utf8').read()
have = {json.loads('"' + k + '"') for k in re.findall(r'^\s*"((?:[^"\\]|\\.)*)":', s, re.M)}
new = ''
for line in sys.stdin.buffer.read().decode('utf8').splitlines():
    if ' => ' not in line: continue
    en, bn = line.strip().split(' => ', 1)
    if en in have: continue
    have.add(en)
    new += f'  {json.dumps(en, ensure_ascii=False)}: {json.dumps(bn, ensure_ascii=False)},\n'
s = s.replace('}\nexport default bn', new + '}\nexport default bn')
open(p, 'w', encoding='utf8', newline='\n').write(s)
