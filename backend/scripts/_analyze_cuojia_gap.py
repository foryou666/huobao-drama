# -*- coding: utf-8 -*-
import re, collections, json

txt = open(r"c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_cuojia_script_v2.txt", encoding="utf-8").read()

speaker_re = re.compile(r"^([^\s【△钩：（:]{1,16})(?:（[^）]+）)?[：:]", re.M)
skip_head = {
    "项", "幕", "集数", "内容", "角色", "身份", "一句话", "用途", "版本", "体裁", "规格", "对标", "原著",
    "核算口径", "男主静音", "作者备注混进正文", "附", "删除打脸线", "同音错认", "地名错记", "盖头遮蔽",
    "崔家两女", "认人不认脸", "知情者范围", "角色名", "开场即冲突", "单集有转折", "甜点周期",
    "可拍摄", "不重复", "时长硬线",
}
speakers = collections.Counter()
for m in speaker_re.finditer(txt):
    name = m.group(1).strip()
    if not name or name in skip_head or name.startswith("第"):
        continue
    speakers[name] += 1

appear = collections.Counter()
appear_eps = collections.defaultdict(set)
ep = None
for line in txt.splitlines():
    em = re.match(r"^第(\d+)集", line)
    if em:
        ep = em.group(1)
    m = re.search(r"出场：(.+)", line)
    if not m:
        continue
    chunk = m.group(1)
    for part in re.split(r"[、，,;/]", chunk):
        part = re.sub(r"（[^）]+）", "", part).strip()
        if part:
            appear[part] += 1
            if ep:
                appear_eps[part].add(ep)

crowd_pat = re.compile(
    r"(满院宾客|满堂宾客|满院下人|众宾客|宾客们|下人们|仆妇们|家丁们|衙役们|"
    r"轿夫们|吹鼓手|鼓手|乐工|丫鬟们|小厮们|亲族|街坊|围观的人|围观人群|"
    r"轿夫|车夫|马夫|驿卒|店小二|掌柜|账房|师爷|捕快|皂隶|更夫|道士|和尚|"
    r"稳婆|奶妈|伴娘|送亲|迎亲|傧相|抬轿|轿班|宾客|下人|仆妇)"
)
crowds = collections.Counter(m.group(1) for m in crowd_pat.finditer(txt))

existing_files = json.load(
    open(r"c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_cuojia_asset_list.json", encoding="utf-8")
)["人物"]
existing = set()
for fn in existing_files:
    base = fn.rsplit(".", 1)[0]
    existing.add(base)
    if "·" in base:
        existing.add(base.split("·")[0])
    if base.endswith("群像"):
        existing.add(base.replace("群像", ""))

alias = {
    "小萤": "祝小萤",
    "九岁的祝小萤": "祝小萤",
    "十一岁的祝小萤": "祝小萤",
    "少年许非墨": "许非墨",
    "角色A": None,
    "角色B": None,
    "角色B ← 通告单依据": None,
}

def canon(n):
    n = n.replace("← 通告单依据", "").replace("←通告单依据", "").strip()
    if n in alias:
        return alias[n]
    return n

def have(n):
    cn = canon(n)
    if cn is None:
        return True
    return cn in existing or n in existing

lines = ["=== SPEAKERS ==="]
for n, c in speakers.most_common():
    if canon(n) is None:
        continue
    tag = "HAVE" if have(n) else "MISS"
    lines.append(f"{c:4d}  [{tag}] {n}")

lines += ["", "=== APPEAR ==="]
for n, c in appear.most_common():
    if canon(n) is None:
        continue
    tag = "HAVE" if have(n) else "MISS"
    eps = ",".join(sorted(appear_eps[n], key=lambda x: int(x))[:10])
    lines.append(f"{c:4d}  [{tag}] {n}  ep {eps}")

lines += ["", "=== CROWD ==="]
for n, c in crowds.most_common():
    tag = "HAVE" if have(n) else "MISS"
    lines.append(f"{c:4d}  [{tag}] {n}")

lines += ["", "=== MISS SPEAKERS ==="]
for n, c in speakers.most_common():
    if not have(n) and canon(n) is not None:
        lines.append(f"{c:4d}  {n}")

lines += ["", "=== MISS APPEAR ==="]
for n, c in appear.most_common():
    if not have(n) and canon(n) is not None:
        eps = ",".join(sorted(appear_eps[n], key=lambda x: int(x)))
        lines.append(f"{c:4d}  {n}  ep {eps}")

out = r"c:\Users\zzyun\Projects\huobao-drama\backend\scripts\_cuojia_gap2.txt"
open(out, "w", encoding="utf-8").write("\n".join(lines))
miss_s = [n for n, _ in speakers.items() if not have(n) and canon(n) is not None]
miss_a = [n for n, _ in appear.items() if not have(n) and canon(n) is not None]
print("speakers", len(speakers), "appear", len(appear))
print("miss speakers", miss_s)
print("miss appear", miss_a)
