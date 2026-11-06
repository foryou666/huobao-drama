#!/usr/bin/env python3
import re
import urllib.request

url = "https://mgc.funshion.com/assets/index-Ced2RNJJ.js"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req, timeout=60) as resp:
    js = resp.read().decode("utf-8", "ignore")
print("len", len(js))

for key in [
    "doubao-2.0-fast",
    "doubao-2.0",
    "doubao-2.5",
    "doubao-2",
    "seedance",
    "image2video",
    "clarity",
    "480p",
    "VideoOptions",
    "n-image2video",
    "estimateCoin",
    "coinCount",
]:
    print(key, js.lower().count(key.lower()))

# chunk filenames
chunks = sorted(set(re.findall(r'["\']([^"\']+?-[A-Za-z0-9]{6,10}\.js)["\']', js)))
print("chunks", len(chunks))
for c in chunks[:40]:
    print(" CHUNK", c)

# nearby context for known model
idx = js.find("doubao-2.0-fast")
print("idx fast", idx)
if idx < 0:
    idx = js.find("doubao")
    print("idx doubao", idx)
if idx >= 0:
    print("CTX", js[max(0, idx - 200): idx + 400])

# look for model option arrays
for m in re.finditer(r'doubao[^"\']{0,80}', js):
    print("HIT", m.group(0)[:80])
    if m.start() > 20:
        break
