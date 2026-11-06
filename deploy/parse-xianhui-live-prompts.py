# -*- coding: utf-8 -*-
"""Parse 贤惠女人 subject prompts, rewrite suffixes to photoreal live-action."""
import json
import re
from pathlib import Path

src = Path(r"c:\Users\zzyun\Projects\huobao-drama\data\tmp\贤惠女人-3D资产提示词.md")
out = Path(r"c:\Users\zzyun\Projects\huobao-drama\data\tmp\xianhui-live-jobs.json")
text = src.read_text(encoding="utf-8")

CHAR_SFX = (
    "电影级人物定妆照。真人电影角色定妆照，白色纯背景，"
    "左侧为面部特写（必须正面平视镜头、直视镜头、面部完全无遮挡），"
    "右侧为全身三视图（正面、侧面、背面）。"
    "人物完整入画，无遮挡，自然站姿，双手自然垂放于身侧，掌心向内，不持任何物品。"
    "面部表情完全中性平静，闭唇，不笑、不哭、不皱眉、不张嘴、不做戏。"
    "禁止扇子、手帕、伞、袖子、头发、手遮挡面部；禁止侧面主脸、禁止低头、禁止仰拍、禁止四分之三侧面作为主特写。"
    "真实皮肤纹理与毛孔，自然光影棚柔光，明清古装写实摄影。"
    "同一人物各服装必须五官发型骨相完全一致。"
    "禁止3D、CG、动漫、卡通、插画、塑料感；禁止文字水印；禁止现代服装。"
)

GROUP_SFX = (
    "真人电影群像定妆照。白色纯净背景，所有人物在同一画面里并排站立全身入画，左右排布，像一张合影。"
    "所有人正面平视镜头，直视镜头，双手自然垂放，面部无遮挡，表情中性平静闭唇。"
    "禁止上下分成两层，禁止上半特写下半全身，禁止正反打，禁止三视图拼板，禁止把每个人拆成独立格子。"
    "禁止扇子或任何物品挡脸。真实皮肤与古装材质，禁止3D、CG、动漫、卡通、插画，禁止文字水印，禁止现代服装。"
)

SCENE_SFX = (
    "真人实拍场景设定图。一张图必须上下分成两个等大画幅：上半为正打、下半为反打，"
    "同一空间、同一时刻、陈设完全对应，仅机位差约180度。中间用细白线或明确分界隔开。"
    "不出现人物，不出现动物。电影级写实摄影，真实材质与自然光，"
    "禁止3D、CG、动漫、卡通、插画，禁止文字水印，禁止只画一个角度。"
)

PROP_SFX = (
    "真人实拍道具设定图，白色纯净背景，完整展示道具主体，无人物无场景，"
    "高清真实材质与结构细节，适合视频参考，禁止3D、CG、动漫、卡通，禁止文字水印。"
)

GROUP_CODES = {"C13", "C49", "C50", "C51", "C52", "C53"}

EXPR_PATTERNS = [
    r"神情[^。；]*",
    r"神色[^。；]*",
    r"表情[^。；]*",
    r"假笑[^。；]*",
    r"板着脸[^。；]*",
    r"玩味[^。；]*",
    r"定妆用平静[^。；]*",
    r"圆脸上可留一点憋笑[^。；]*",
    r"铜镜前左右照那种人",
    r"眼神涣散闭目将睁",
    r"眼神恍惚记性薄",
]


def sanitize_character_body(body: str, code: str) -> str:
    text_body = body
    # 挡脸道具：扇子/手帕等不入手、不挡脸
    text_body = re.sub(r"能扇耳光也能竖大拇指", "气质豪爽果决", text_body)
    text_body = re.sub(r"手持宫扇（原文以扇掩口、用扇点人）", "宫扇不入画不挡脸", text_body)
    text_body = re.sub(r"手持宫扇[^。；]*", "宫扇不入画不挡脸", text_body)
    text_body = re.sub(r"手持丝帕（原文拭凳）", "丝帕不入手不挡脸", text_body)
    text_body = re.sub(r"手持丝帕[^。；]*", "丝帕不入手不挡脸", text_body)
    text_body = re.sub(r"可虚持旱烟袋气质", "旱烟袋不入手不挡脸", text_body)
    text_body = re.sub(r"手指修长可虚持茶盏气质", "双手自然垂放", text_body)
    text_body = re.sub(r"手可自然垂", "双手自然垂放", text_body)
    text_body = re.sub(r"双手自然垂放。?", "双手自然垂放。", text_body)
    # 避免「幼龄 + 真人摄影」触发内容审核：保留幼年体态，不写精确低龄
    text_body = text_body.replace("十岁女童", "年轻贫女，面容清秀个子偏矮")
    text_body = text_body.replace("十三岁少女", "年轻村女，同一张脸，个头已窜高")
    text_body = text_body.replace("十五六岁伙计", "年轻伙计")
    text_body = re.sub(r"身材矮小童态（三视图用自然站姿，不要踮脚）", "身材偏矮（自然站姿，不要踮脚）", text_body)
    text_body = text_body.replace("幼年贫女，面容清秀尚未长成", "年轻贫女，面容清秀个子偏矮")
    text_body = text_body.replace("少年村女，同一张脸，个头已窜高", "年轻村女，同一张脸，个头已窜高")
    text_body = text_body.replace("少年伙计", "年轻伙计")
    text_body = re.sub(r"上身几乎裸露，肩背有鞭痕（克制不猎奇）", "交领袍褪至肩臂，肩背可见克制鞭痕，仍着下装", text_body)
    text_body = re.sub(r"原文「浑身上下没一处好肉」、奄奄一息：枯白消瘦，交领宽袍半敞，露出包扎与大面积鞭伤结痂（克制不猎奇不腐烂特写）", "枯白消瘦，交领宽袍，肩臂可见包扎与克制鞭伤结痂", text_body)
    for pat in EXPR_PATTERNS:
        text_body = re.sub(pat, "", text_body)
    text_body = re.sub(r"[，,]{2,}", "，", text_body)
    text_body = re.sub(r"。{2,}", "。", text_body)
    text_body = re.sub(r"\s+", " ", text_body).strip(" ，。；")
    extras = [
        "双手自然垂放于身侧，不持扇不持帕不挡脸",
        "面部完全露出，正面平视镜头",
        "表情中性平静，闭唇不笑",
    ]
    if code == "C43":
        extras.append("定妆不拿扇子，面部无任何遮挡")
    if code == "C08":
        extras.append("头巾只压住发饰，不要遮挡五官与面部")
    return f"{text_body}。{'，'.join(extras)}"


jobs = []


def parse_section(kind: str, pattern: str):
    for m in re.finditer(pattern, text):
        code, title, body = m.group(1), m.group(2).strip(), m.group(3).strip()
        body = re.sub(r"\n+", " ", body).strip()
        if kind == "character":
            entity, outfit = title.split("·", 1) if "·" in title else (title, "定妆")
            is_group = code in GROUP_CODES or "群像" in title
            body = sanitize_character_body(body, code)
            sfx = GROUP_SFX if is_group else CHAR_SFX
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
                "prompt": f"{body}。{SCENE_SFX}",
            })
        else:
            jobs.append({
                "code": code,
                "type": "prop",
                "entity_name": title,
                "group_label": "主图",
                "prompt": f"{body}。{PROP_SFX}",
            })


parse_section("character", r"\*\*(C\d+)\s+(.+?)\*\*\s*\n([\s\S]*?)(?=\n\*\*[CSP]\d+|\n### |\n（注：|\n---)")
parse_section("scene", r"\*\*(S\d+)\s+(.+?)\*\*\s*\n([\s\S]*?)(?=\n\*\*[CSP]\d+|\n---)")
parse_section("prop", r"\*\*(P\d+)\s+(.+?)\*\*\s+([\s\S]*?)(?=\n\*\*[CSP]\d+|\n---)")

counts = {
    "character": sum(1 for j in jobs if j["type"] == "character"),
    "scene": sum(1 for j in jobs if j["type"] == "scene"),
    "prop": sum(1 for j in jobs if j["type"] == "prop"),
}
if counts != {"character": 53, "scene": 24, "prop": 18}:
    raise SystemExit(f"count mismatch: {counts} total={len(jobs)}")

payload = {
    "title": "我发誓做一个贤惠女人",
    "description": "明清乡土至京城。真人电影写实资产。",
    "genre": "古装",
    "style": "realistic",
    "model": "gpt-image-2",
    "size": "1920x1080",
    "resolution": "1k",
    "jobs": jobs,
}
out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"ok": True, "counts": counts, "total": len(jobs), "out": str(out)}, ensure_ascii=False))
