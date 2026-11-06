#!/usr/bin/env python3
import urllib.request

url = "https://mgc.funshion.com/assets/index-Ced2RNJJ.js"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req, timeout=40) as resp:
    js = resp.read().decode("utf-8", "ignore")

for key in ["p1e(", "m1e(", "select-options", "charge-point", "tabAppCode"]:
    start = 0
    n = 0
    print("########", key)
    while n < 6:
        idx = js.find(key, start)
        if idx < 0:
            break
        n += 1
        print(js[max(0, idx - 180): idx + 220])
        print("----")
        start = idx + len(key)
    print("total-shown", n)
