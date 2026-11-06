# -*- coding: utf-8 -*-
import os, re, collections

txt = open(r"c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_cuojia_script_v2.txt", encoding="utf-8").read()

# speakers: 角色名（情绪）：" or 角色名："
speaker_re = re.compile(r"^([^\s【△钩]{1,20})(?:（[^）]+）)?[：:]", re.M)
speakers = collections.Counter()
for m in speaker_re.finditer(txt):
    name = m.group(1).strip()
    if name in ("项", "幕", "集数", "内容", "角色", "身份", "一句话", "用途", "版本", "体裁", "规格", "对标", "原著"):
        continue
    if re.match(r"^第", name):
        continue
    speakers[name] += 1

# 出场 lists
appear = collections.Counter()
for m in re.finditer(r"出场：([^\n]+)", txt):
    chunk = m.group(1)
    for part in re.split(r"[、，,;/]", chunk):
        part = part.strip()
        part = re.sub(r"（[^）]+）", "", part).strip()
        if part:
            appear[part] += 1

# locations
locs = collections.Counter()
for m in re.finditer(r"【场景\s*\d+】\s*(?:内|外)\.\s*([^·\n]+)\s*·\s*([^\s　]+)", txt):
    loc = m.group(1).strip()
    time = m.group(2).strip()
    locs[f"{loc} · {time}"] += 1

print("=== SPEAKERS", len(speakers), "===")
for n,c in speakers.most_common():
    print(f"{c:4d}  {n}")

print("\n=== APPEAR", len(appear), "===")
for n,c in appear.most_common():
    print(f"{c:4d}  {n}")

print("\n=== LOCS", len(locs), "===")
for n,c in locs.most_common():
    print(f"{c:3d}  {n}")
