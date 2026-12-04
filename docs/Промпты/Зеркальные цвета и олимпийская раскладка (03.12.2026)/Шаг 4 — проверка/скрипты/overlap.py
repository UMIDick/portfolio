"""Наезжает ли 3D-макет на ссылку «← Портфолио»: разница снимков «с 3D» и «без 3D» = контур макета.

python overlap.py <папка снимков> <замеры.json> [TAG]
Печатает для каждой страницы: верх макета (CSS px), верх макета под ссылкой, низ ссылки, наезд да/нет.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

folder, meas = sys.argv[1], sys.argv[2]
tag = sys.argv[3] if len(sys.argv) > 3 else "после"
data = json.load(open(meas, encoding="utf-8"))
rows = []
for size, pages in data.items():
    for slug, p in pages.items():
        if not isinstance(p, dict) or "back" not in p:
            continue
        a = os.path.join(folder, f"{tag} {size} {slug} 1 первый экран.png")
        b = os.path.join(folder, f"{tag} {size} {slug} 1 первый экран (без 3D).png")
        if not (os.path.exists(a) and os.path.exists(b)):
            continue
        B = np.asarray(Image.open(b).convert("RGB")).astype(int)
        # Снимки «— поворот k» (SPIN=N): контур макета — объединение по всем поворотам
        spins = [a] + sorted(os.path.join(folder, f) for f in os.listdir(folder)
                             if f.startswith(f"{tag} {size} {slug} 1 первый экран — поворот "))
        diff = np.zeros(B.shape[:2], bool)
        for f in spins:
            A = np.asarray(Image.open(f).convert("RGB")).astype(int)
            diff |= np.abs(A - B).sum(axis=2) > 40
        dpr = p["dpr"]
        ys, xs = np.nonzero(diff)
        if not len(ys):
            rows.append((size, slug, None))
            continue
        top = ys.min() / dpr
        bk = p["back"]
        x0, x1 = int((bk["x"] - 6) * dpr), int((bk["x"] + bk["w"] + 6) * dpr)
        under = diff[:, max(0, x0):x1]
        uy = np.nonzero(under.any(axis=1))[0]
        top_under = uy.min() / dpr if len(uy) else None
        link_bottom = bk["y"] + bk["h"]
        # Текст ссылки — по высоте строки; наезд: макет выше низа ссылки в её полосе по горизонтали
        hit = top_under is not None and top_under < link_bottom
        rows.append((size, slug, dict(top=round(top), top_under=None if top_under is None else round(top_under),
                                      link=f'{bk["y"]}–{link_bottom}', hit=hit, header_bottom=p["header"]["y"] + p["header"]["h"],
                                      h1=p["h1"]["y"], shots=len(spins))))
for size, slug, r in rows:
    print(f"{size:>5} {slug:<10}", "нет макета" if r is None else
          f"верх макета {r['top']:>4}  под ссылкой {str(r['top_under']):>5}  ссылка {r['link']:>7}  шапка до {r['header_bottom']}  "
          f"h1 {r['h1']}  снимков {r['shots']}  {'НАЕЗД' if r['hit'] else 'ок'}")
