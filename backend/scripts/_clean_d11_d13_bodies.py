# -*- coding: utf-8 -*-
from pathlib import Path

p = Path(__file__).resolve().parents[1] / 'src' / 'data' / 'comic-course-curriculum.ts'
t = p.read_text(encoding='utf-8')

needles = [
    '50mm', '85mm', '【镜头', '本条OS必须', '本条台词', '本条章海',
    '语速快。开场', '节奏快，全程', '节奏快；OS', '禁止血腥尸体',
    '夜，控制室。本条', '夜，现实控制室。本条', '夜，控制室。桌面',
    '【闪回】控制室视频窗。本条', '【闪回】控制室。本条',
    '硬切回夜班控制室', '夜，城东施工围挡外。探照灯', '夜，围挡口对峙',
    '｜△叠声】',
]
prefixes = ('【0-', '【1-', '【2-', '【3-', '【4-', '【5-', '【6-', '【7-', '【8-', '【9-', '【15-', '【19-')


def drop_line(line: str) -> bool:
    s = line.strip()
    if not (s.startswith("'") or s.startswith('"')):
        return False
    if any(n in s for n in needles):
        return True
    inner = s[1:]
    return inner.startswith(prefixes)


def clean_between(a: str, b: str) -> int:
    global t
    i = t.find(a)
    j = t.find(b)
    if i < 0 or j < 0:
        raise SystemExit(f'miss {a!r} {b!r}')
    lines = t[i:j].split('\n')
    kept = [ln for ln in lines if not drop_line(ln)]
    t = t[:i] + '\n'.join(kept) + t[j:]
    return len(lines) - len(kept)


n1 = clean_between('  day(11, ', '  day(12, ')
n2 = clean_between('  day(13, ', '  day(14, ')
p.write_text(t, encoding='utf-8')
print('dropped', n1, n2)
