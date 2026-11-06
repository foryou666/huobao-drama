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
print("raw_chunks", len(chunks))
names = []
for c in chunks:
    name = c.replace("./", "")
    if "/" not in name:
        name = "assets/" + name
    if name.startswith("http"):
        continue
    if name not in names:
        names.append(name)
print("names", len(names), names[:8])

def scan(name):
    url = name if name.startswith("http") else base + "/" + name.lstrip("/")
    try:
        js = get(url)
    except Exception as e:
        return name, str(e), None
    if re.search(r'doubao|seedance-2|2\.0-fast|480p|720p|1080p', js, re.I):
        models = sorted(set(re.findall(r'["\']((?:doubao|seedance)[^"\']{0,80})["\']', js, re.I)))
        labels = sorted(set(re.findall(r'["\']([^"\']{0,40}(?:2\.5|Seedance|S 2)[^"\']{0,40})["\']', js)))
        return name, len(js), {"models": models[:60], "labels": labels[:40]}
    return name, len(js), None

hits = 0
with ThreadPoolExecutor(max_workers=10) as ex:
    for name, info, data in ex.map(scan, names):
        if data:
            hits += 1
            print("HIT", name, info)
            print(data)
print("hit_count", hits)
