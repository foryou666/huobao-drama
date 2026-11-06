#!/usr/bin/env python3
import re
import urllib.request

url = "https://mgc.funshion.com/assets/comicStepConfig-Dsg2EqdK.js"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req, timeout=40) as resp:
    js = resp.read().decode("utf-8", "ignore")
print("len", len(js))

for key in ["doubao-2.0-fast", "doubao-2.0", "doubao-2.5", "doubao-2", "2.5", "480p", "720p", "1080p", "clarity", "coin"]:
    print(f"count {key}: {js.count(key)}")

for m in re.finditer(r'doubao[^"\']{0,80}', js):
    start = max(0, m.start() - 180)
    end = min(len(js), m.end() + 220)
    print("----")
    print(js[start:end])

print("=====2.5 contexts=====")
for m in re.finditer(r'2\.5', js):
    ctx = js[max(0, m.start()-80): m.end()+80]
    if "svg" in ctx or "L1" in ctx or "path" in ctx:
        continue
    print(ctx)
    print("----")
