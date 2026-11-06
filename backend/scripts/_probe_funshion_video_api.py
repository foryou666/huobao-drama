#!/usr/bin/env python3
import urllib.request

url = "https://mgc.funshion.com/assets/index-Ced2RNJJ.js"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req, timeout=40) as resp:
    js = resp.read().decode("utf-8", "ignore")

keys = [
    "appbox/video/",
    "video/select-options",
    "video/charge-point",
    "video/task",
    "entry/select-options",
    "sd2Permission",
    "text2video",
    "n-image2video",
    "checkModel",
]
for key in keys:
    start = 0
    n = 0
    while True:
        idx = js.find(key, start)
        if idx < 0:
            break
        n += 1
        if n <= 4:
            print("====", key, n, idx)
            print(js[max(0, idx - 220): idx + 260])
            print()
        start = idx + len(key)
    print(key, "total", n)
