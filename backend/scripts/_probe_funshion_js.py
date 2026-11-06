#!/usr/bin/env python3
import re
import urllib.request

UA = {"User-Agent": "Mozilla/5.0"}
base = "https://mgc.funshion.com"

def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()

html = get(base + "/ai-app/video").decode("utf-8", "ignore")
srcs = re.findall(r'src="([^"]+\.js[^"]*)"', html)
hrefs = re.findall(r'href="([^"]+\.js[^"]*)"', html)
print("html scripts", srcs)
print("html hrefs", hrefs[:10])

# also look for chunk preload
pre = re.findall(r'/(assets/[^"\']+\.js)', html)
print("assets", sorted(set(pre))[:30])

needles = [
    r"doubao[-_][A-Za-z0-9._-]{0,48}",
    r"seedance[-_]?[A-Za-z0-9._-]{0,48}",
    r"2\.5",
    r"VideoOptions",
    r"n-image2video",
]
found = {}
for src in sorted(set(srcs + [base + p if p.startswith("/") else p for p in pre])):
    url = src if src.startswith("http") else (base + src if src.startswith("/") else base + "/" + src)
    try:
        js = get(url).decode("utf-8", "ignore")
    except Exception as e:
        print("fail", url, e)
        continue
    print("js", url, "len", len(js))
    for pat in needles:
        ms = re.findall(pat, js, flags=re.I)
        if ms:
            uniq = []
            for m in ms:
                if m not in uniq:
                    uniq.append(m)
            found.setdefault(url[-60:], {})[pat] = uniq[:40]

    # tighter: quoted model-like strings near doubao
    models = re.findall(r'["\'](doubao[^"\']{0,60}|seedance[^"\']{0,60})["\']', js, flags=re.I)
    labels = re.findall(r'["\']([^"\']{0,40}2\.5[^"\']{0,40})["\']', js)
    if models:
        print("MODELS", url[-50:], sorted(set(models))[:40])
    if labels:
        print("LABELS25", url[-50:], sorted(set(labels))[:40])

print("DONE")
