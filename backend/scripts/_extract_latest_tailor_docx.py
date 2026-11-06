import zipfile
import re
from pathlib import Path

root = Path('Z:/')
src_dir = next(p for p in root.iterdir() if p.is_dir() and ('裁缝' in p.name or '天衣' in p.name))
docx = next(p for p in src_dir.iterdir() if p.is_file() and p.suffix.lower() == '.docx' and '修改' in p.name)
print('DOCX', docx.name, docx.stat().st_size)

out_dir = Path(r'c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_tailor_latest_docx')
if out_dir.exists():
    import shutil
    shutil.rmtree(out_dir)
out_dir.mkdir(parents=True)
with zipfile.ZipFile(docx, 'r') as z:
    z.extractall(out_dir)
    print('extracted', len(z.namelist()))

xml = (out_dir / 'word' / 'document.xml').read_text(encoding='utf-8')
texts = re.findall(r'<w:t[^>]*>([^<]*)</w:t>', xml)
full = ''.join(texts)
full = (full.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
        .replace('&quot;', '"'))
full = re.sub(r'&#(\d+);', lambda m: chr(int(m.group(1))), full)

txt_path = Path(r'c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_tailor_latest_script.txt')
txt_path.write_text(full, encoding='utf-8')
print('script_len', len(full))
print('---HEAD---')
print(full[:1800])
print('---TAIL---')
print(full[-800:])

print('\n=== markers ===')
markers = list(re.finditer(r'第\s*([0-9一二三四五六七八九十百零〇两]+)\s*集', full))
uniq = []
seen = set()
for m in markers:
    key = m.group(0)
    if key in seen:
        continue
    seen.add(key)
    uniq.append((m.start(), key, full[m.start():m.start()+40].replace('\n',' ')))
print('raw_markers', len(markers), 'unique', len(uniq))
for item in uniq[:80]:
    print(item[0], item[1], '|', item[2])

print('\n=== styled heads ===')
heads1 = list(re.finditer(r'第\s*(\d+)\s*集\s*([\u4e00-\u9fffA-Za-z0-9·（）()]{1,24}?)(?=本集钩子|【场景|△|出场：)', full))
print('pattern1', len(heads1))
seen_n = set()
for m in heads1:
    n = int(m.group(1))
    if n in seen_n:
        continue
    seen_n.add(n)
    print(n, m.group(2))

heads2 = list(re.finditer(r'【第(\d+)集】', full))
print('pattern2', len(heads2))
for m in heads2:
    print(m.group(1), full[m.start():m.start()+60].replace('\n',' '))
