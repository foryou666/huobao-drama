#!/usr/bin/env python3
import re
import urllib.request

UA = {"User-Agent": "Mozilla/5.0"}
base = "https://mgc.funshion.com"

def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as resp:
        return resp.read().decode("utf-8", "ignore")

files = [
    "/assets/useVideoInputClarityFilter-BTkOGSUr.js",
    "/assets/ModelSelector-Ur2tFERf.js",
    "/assets/comicStepConfig-Dsg2EqdK.js",
    "/assets/index-Ced2RNJJ.js",
    "/assets/FrameImage-B7gGwjvT.js",
]
for path in files:
    js = get(base + path)
    print("====", path, len(js))
    for pat in [
        r"/service/[A-Za-z0-9_./-]{6,100}",
        r"select-options",
        r"charge-point",
        r"videomodel",
        r"doubao[^\"']{0,40}",
        r"2\.5",
    ]:
        ms = re.findall(pat, js)
        if not ms:
            continue
        uniq = []
        for m in ms:
            if m not in uniq:
                uniq.append(m)
        if pat in ("2\\.5",):
            continue
        print(pat, uniq[:25])

    # print videomodel / select-options contexts
    for key in ["videomodel", "select-options", "charge-point", "doubao-2", "n-image2video"]:
        idx = js.find(key)
        if idx >= 0:
            print("CTX", key, js[max(0, idx - 160): idx + 200].replace("\n", " "))
