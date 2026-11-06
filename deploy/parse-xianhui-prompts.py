# -*- coding: utf-8 -*-
import json
import re
from pathlib import Path

src = Path(r"c:\Users\zzyun\Projects\huobao-drama\data\tmp\贤惠女人-3D资产提示词.md")
out = Path(r"c:\Users\zzyun\Projects\huobao-drama\data\tmp\xianhui-jobs.json")
text = src.read_text(encoding="utf-8")


def suffix_after(title: str) -> str:
    m = re.search(rf"\*\*{re.escape(title)}\*\*\s*```\n(.*?)```", text, re.S)
    if not m:
        raise SystemExit(f"missing suffix {title}")
    return m.group(1).strip()


char_sfx = suffix_after("人物统一后缀（单人定妆，每条末尾必须带上）")
group_sfx = suffix_after("群像统一后缀（C13、C49–C53，不要用单人三视图，不要上下分屏）")
scene_sfx = suffix_after("场景统一后缀")
prop_sfx = suffix_after("道具统一后缀")

GROUP_CODES = {"C13", "C49", "C50", "C51", "C52", "C53"}

jobs = []


def parse_section(kind: str, pattern: str, suffix: str):
    for m in re.finditer(pattern, text):
        code, title, body = m.group(1), m.group(2).strip(), m.group(3).strip()
        body = re.sub(r"\n+", " ", body).strip()
        if kind == "character":
            entity, outfit = title.split("·", 1) if "·" in title else (title, "定妆")
            sfx = group_sfx if (code in GROUP_CODES or "群像" in title) else suffix
            jobs.append({
                "code": code,
                "type": "character",
                "entity_name": entity.strip(),
                "group_label": outfit.strip(),
                "prompt": f"{body}。{sfx}",
            })
        elif kind == "scene":
            jobs.append({
                "code": code,
                "type": "scene",
                "entity_name": title,
                "group_label": "正反打",
                "prompt": f"{body}。{suffix}",
            })
        else:
            jobs.append({
                "code": code,
                "type": "prop",
                "entity_name": title,
                "group_label": "主图",
                "prompt": f"{body}。{suffix}",
            })


parse_section("character", r"\*\*(C\d+)\s+(.+?)\*\*\s*\n([\s\S]*?)(?=\n\*\*[CSP]\d+|\n### |\n（注：|\n---)", char_sfx)
parse_section("scene", r"\*\*(S\d+)\s+(.+?)\*\*\s*\n([\s\S]*?)(?=\n\*\*[CSP]\d+|\n---)", scene_sfx)
parse_section("prop", r"\*\*(P\d+)\s+(.+?)\*\*\s+([\s\S]*?)(?=\n\*\*[CSP]\d+|\n---)", prop_sfx)

counts = {
    "character": sum(1 for j in jobs if j["type"] == "character"),
    "scene": sum(1 for j in jobs if j["type"] == "scene"),
    "prop": sum(1 for j in jobs if j["type"] == "prop"),
}
if counts != {"character": 53, "scene": 24, "prop": 18}:
    raise SystemExit(f"count mismatch: {counts} total={len(jobs)}")

payload = {
    "title": "我发誓做一个贤惠女人",
    "description": "明清乡土至京城。三维CG半写实美型资产。",
    "genre": "古装",
    "style": "3d_semi_real",
    "model": "gpt-image-2",
    "size": "1920x1080",
    "resolution": "1k",
    "jobs": jobs,
}
out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"ok": True, "counts": counts, "total": len(jobs), "out": str(out)}, ensure_ascii=False))
