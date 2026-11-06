import os
import zipfile
import re
from pathlib import Path

root = Path('Z:/')
target_dir = None
target_docx = None
for p in root.iterdir():
    if p.is_dir() and ('裁缝' in p.name or '天衣' in p.name):
        target_dir = p
        for c in p.iterdir():
            if c.suffix.lower() == '.docx' and '裁缝' in c.name:
                target_docx = c
                break

print('DIR', target_dir)
print('DOCX', target_docx, target_docx.stat().st_size if target_docx else None)

if not target_docx:
    raise SystemExit('docx not found')

out_dir = Path(r'c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_tailor_user_docx')
out_dir.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(target_docx, 'r') as z:
    z.extractall(out_dir)
    print('extracted', len(z.namelist()), 'files')

xml = (out_dir / 'word' / 'document.xml').read_text(encoding='utf-8')
texts = re.findall(r'<w:t[^>]*>([^<]*)</w:t>', xml)
full = ''.join(texts)
full = (full.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
        .replace('&quot;', '"'))
full = re.sub(r'&#(\d+);', lambda m: chr(int(m.group(1))), full)

txt_path = Path(r'c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_tailor_user_script.txt')
txt_path.write_text(full, encoding='utf-8')
print('script_len', len(full))

heads = list(re.finditer(r'第\s*(\d+)\s*集\s*([\u4e00-\u9fffA-Za-z0-9·（）()]{1,24}?)(?=本集钩子|【场景|△|出场：)', full))
print('heads', len(heads))
seen = set()
for m in heads:
    n = int(m.group(1))
    if n in seen:
        continue
    seen.add(n)
    print(f'{n}\t{m.group(2)}')
missing = [i for i in range(1, 42) if i not in seen]
print('missing', missing)
print('HEAD', full[:400].replace('\n', ' '))
