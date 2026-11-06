#!/usr/bin/env python3
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor

UA = {"User-Agent": "Mozilla/5.0"}
base = "https://mgc.funshion.com"

def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as resp:
        return resp.read().decode("utf-8", "ignore")

index = get(base + "/assets/index-Ced2RNJJ.js")
chunks = sorted(set(re.findall(r'["\']([^"\']+?-[A-Za-z0-9]{6,12}\.js)["\']', index)))
names = []
for c in chunks:
    name = c.replace("./", "")
    if "/" not in name:
        name = "assets/" + name
    if not name.startswith("http") and name not in names:
        names.append(name)
# always include interesting known files
for extra in [
    "assets/comicStepConfig-Dsg2EqdK.js",
    "assets/Charge-CCG8BraU.js",
    "assets/index-C81LbmAi.js",
    "assets/FrameImage-B7gGwjvT.js",
]:
    if extra not in names:
        names.append(extra)

pats = [
    r"/service/[^\"'`]{0,80}",
    r"video/task",
    r"appbox",
    r"2\.5",
    r"Seedance 2",
    r"豆包",
]

def scan(name):
    url = base + "/" + name.lstrip("/")
    try:
        js = get(url)
    except Exception as e:
        return name, None, str(e)
    interesting = False
    if re.search(r'appbox/video|VideoOptions|selectedModel|doubao-2|seedance 2|2\.5|星币|coinCount', js, re.I):
        interesting = True
    if not interesting:
        return name, None, len(js)
    apis = sorted(set(re.findall(r'/service/[A-Za-z0-9_./-]{3,90}', js)))[:40]
    models = sorted(set(re.findall(r'["\']((?:doubao|seedance)[^"\']{0,80})["\']', js, re.I)))
    zh = sorted(set(re.findall(r'[\u4e00-\u9fff]{0,8}2\.5[\u4e00-\u9fff]{0,12}', js)))
    labels = sorted(set(re.findall(r'["\']([^"\']{0,20}(?:2\.0|2\.5|Fast|Pro|Mini)[^"\']{0,20})["\']', js)))
    return name, len(js), {"apis": apis, "models": models, "zh": zh, "labels": labels[:30]}

hits = 0
with ThreadPoolExecutor(max_workers=10) as ex:
    for name, n, data in ex.map(scan, names):
        if data:
            hits += 1
            print("HIT", name, n)
            print(data)
print("done hits", hits)
