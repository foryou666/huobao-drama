import re
import json
from pathlib import Path

full = Path(r'c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_tailor_latest_script.txt').read_text(encoding='utf-8')
start = full.find('第1集 夺店')
if start < 0:
    raise SystemExit('cannot find 第1集 夺店')
body = full[start:]

re_head = re.compile(r'第\s*(\d+)\s*集\s*([\u4e00-\u9fffA-Za-z0-9·（）()]{1,24}?)(?=本集钩子|【场景|△|出场：)')
matches = list(re_head.finditer(body))
seen = set()
unique = []
for m in matches:
    n = int(m.group(1))
    if n in seen:
        continue
    seen.add(n)
    unique.append({'n': n, 'title': m.group(2), 'index': m.start()})

missing = [i for i in range(1, 42) if i not in seen]
print('eps', len(unique), 'missing', missing)

episodes = []
for i, u in enumerate(unique):
    nxt = unique[i + 1]['index'] if i + 1 < len(unique) else len(body)
    content = body[u['index']:nxt].strip()
    episodes.append({
        'episode_number': u['n'],
        'title': f"第{u['n']}集 {u['title']}".strip(),
        'content': content,
        'char_count': len(content),
        'scene_count': len(re.findall(r'【场景\s*\d+】', content)),
    })

out = Path(r'c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_tailor_latest_episodes.json')
out.write_text(json.dumps({'episodes': episodes}, ensure_ascii=False, indent=2), encoding='utf-8')
print('wrote', out)

old_path = Path(r'c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_tailor_episodes.json')
old = json.loads(old_path.read_text(encoding='utf-8'))['episodes']
old_map = {e['episode_number']: e for e in old}

print('\nep\ttitle\tchars\tscenes\tvs_old_title\tvs_old_chars\tdiff')
for e in episodes:
    o = old_map.get(e['episode_number'])
    if not o:
        print(e['episode_number'], e['title'], e['char_count'], e['scene_count'], 'NEW')
        continue
    same_title = e['title'] == o['title']
    dchars = e['char_count'] - o['char_count']
    print(f"{e['episode_number']}\t{e['title']}\t{e['char_count']}\t{e['scene_count']}\t{same_title}\t{o['char_count']}\t{dchars:+d}")
