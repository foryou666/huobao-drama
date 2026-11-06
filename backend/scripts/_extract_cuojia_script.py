# -*- coding: utf-8 -*-
import os
import re
import zipfile

root = r"C:\lingjing\错嫁有喜"
docx = os.path.join(root, "错嫁有喜_剧本改完版.docx")
out_dir = r"c:\Users\zzyun\Projects\huobao-drama\backend\scripts"
xml_out = os.path.join(out_dir, "_cuojia_docx")
txt_out = os.path.join(out_dir, "_cuojia_script.txt")
os.makedirs(xml_out, exist_ok=True)

with zipfile.ZipFile(docx) as z:
    z.extractall(xml_out)
    xml = z.read("word/document.xml").decode("utf-8")

paras = xml.split("</w:p>")
lines = []
for p in paras:
    texts = re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p)
    if not texts:
        lines.append("")
        continue
    s = "".join(texts)
    s = (
        s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
    )
    s = re.sub(r"&#(\d+);", lambda m: chr(int(m.group(1))), s)
    lines.append(s)

full = re.sub(r"\n{3,}", "\n\n", "\n".join(lines))
open(txt_out, "w", encoding="utf-8").write(full)
print("len", len(full), "lines", len(lines))
markers = re.findall(r"第\s*[0-9一二三四五六七八九十百零〇两]{1,8}\s*集", full)
uniq = list(dict.fromkeys(markers))
print("markers", len(markers), "unique", len(uniq))
print("unique", " | ".join(uniq[:80]))
print("===== HEAD =====")
print(full[:5000])
