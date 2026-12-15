"""Значки Nurafshon в стиле site/public/icons (1189 px, как make_icons.py для Datacentr и Nukus).

План — из PDF рабочих чертежей XONADON (Revit): стены — по контурам разреза (штрих 1.42 pt) листа 1.2
«Обмерный план», новая Т-образная перегородка у входа — заливка листа 6.1, остекление — тонкая линия
в проёмах наружной стены. Пишет <slug>-dark/-light (как у университетских), затем зеркальные
<slug>-head (в покое) и <slug>-full (под курсором) — как у Datacentr и Nukus (решение владельца 03.12).

Запуск: python nurafshon_icons.py <PDF> <папка вывода> [bg ink] [имя]
"""
import sys
from pathlib import Path

import cv2
import numpy as np
import pymupdf
from PIL import Image, ImageDraw, ImageFont

FONT = Path(r"C:/Claude/portfolio/site/public/fonts/GOST_A.ttf")
SIZE, K = 1189, 2
RADIUS, BORDER = 192, 6
RULE_Y = (198, 204)
FONT_SIZE, TRACK, TITLE_TOP, NUM_TOP = 69, 1.6, 85, 1078
PLAN_CX, PLAN_CY, PLAN_W, PLAN_H = 594, 668, 800, 690
TITLE = "КВАРТИРА NURAFSHON"
LABEL = "1-38"

PAGE_WALLS, PAGE_FURN = 3, 9          # листы 1.2 и 6.1 (номера страниц PDF)
CLIP = (80, 60, 520, 760)             # область плана на листе, pt (легенда правее)
R = 4                                 # px на pt при разборе листа
PT_M = 0.0176                         # 1 pt листа = 17,6 мм (масштаб 1:50)
# Т-образная перегородка у входа (лист 6.1, заливка «новые перегородки»), pt
PARTITION = [(215.3, 601.3, 221.0, 721.7), (198.3, 595.7, 255.1, 601.3)]
THIN_W = 4.0                          # тонкие линии, px значка
GLASS_W = 3.0


def pts(it):
    if it[0] == "l":
        return [it[1], it[2]]
    if it[0] == "re":
        r = it[1]
        return [r.tl, r.tr, r.br, r.bl, r.tl]
    if it[0] == "qu":
        q = it[1]
        return [q.ul, q.ur, q.lr, q.ll, q.ul]
    if it[0] == "c":
        return [it[1], it[2], it[3], it[4]]
    return []


def wall_mask(doc) -> np.ndarray:
    """Стены = узкие области между линиями разреза (дальше 0.3 м от линии нет ни одной точки)."""
    p = doc[PAGE_WALLS - 1]
    x0, y0, x1, y1 = CLIP
    m = np.zeros((int((y1 - y0) * R), int((x1 - x0) * R)), np.uint8)
    for d in p.get_drawings():
        if d["type"] != "s" or (d.get("width") or 0) < 1.4 or max(d["color"] or (1,)) > 0.1:
            continue
        for it in d["items"]:
            P = np.array([((v.x - x0) * R, (v.y - y0) * R) for v in pts(it)], np.int32)
            if len(P) > 1:
                cv2.polylines(m, [P], False, 255, 2)
    n, lab, st, _ = cv2.connectedComponentsWithStats(255 - m, connectivity=4)
    dist = cv2.distanceTransform(255 - m, cv2.DIST_L2, 3)
    out = m.copy()
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if a < 20 or x == 0 or y == 0 or x + w >= m.shape[1] or y + h >= m.shape[0]:
            continue
        if dist[lab == i].max() < 0.3 / PT_M * R:
            out[lab == i] = 255
    return cv2.morphologyEx(out, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))


def glass_runs(walls: np.ndarray):
    """Проёмы правой наружной стены (окна): отрезки по её оси, где стены нет. pt листа."""
    ys, xs = np.nonzero(walls)
    right = xs.max()
    col = walls[:, right - 3 * R: right - 1]
    filled = col.max(axis=1) > 0
    y_top, y_bot = ys.min(), ys.max()
    # толщина наружной стены — по самой длинной сплошной полосе у правого края
    row = walls[(y_top + y_bot) // 2 - 40: (y_top + y_bot) // 2 + 40]
    runs, start = [], None
    for y in range(y_top, y_bot + 1):
        if not filled[y] and start is None:
            start = y
        if filled[y] and start is not None:
            if y - start > 0.4 / PT_M * R:
                runs.append((start, y))
            start = None
    # ось стены: середина толщины у ближайшего простенка
    out = []
    for a, b in runs:
        probe = walls[max(a - 6, 0), :]
        xs_ = np.nonzero(probe)[0]
        xs_ = xs_[xs_ > right - 1.0 / PT_M * R]
        xm = (xs_.min() + right) / 2 if len(xs_) else right - 10
        out.append(((xm / R + CLIP[0], a / R + CLIP[1]), (xm / R + CLIP[0], b / R + CLIP[1])))
    return out


def text_centered(dr, top, text, fill):
    font = ImageFont.truetype(str(FONT), FONT_SIZE * K)
    widths = [dr.textlength(ch, font=font) for ch in text]
    total = sum(widths) + TRACK * K * (len(text) - 1)
    x = SIZE * K / 2 - total / 2
    y = top * K - font.getbbox("М", anchor="la")[1]
    for ch, w in zip(text, widths):
        dr.text((x, y), ch, font=font, fill=fill, anchor="la")
        x += w + TRACK * K


def plan(doc):
    walls = wall_mask(doc)
    ys, xs = np.nonzero(walls)
    bx0, bx1 = xs.min() / R + CLIP[0], (xs.max() + 1) / R + CLIP[0]
    by0, by1 = ys.min() / R + CLIP[1], (ys.max() + 1) / R + CLIP[1]
    sc = min(PLAN_W / (bx1 - bx0), PLAN_H / (by1 - by0))  # px значка на pt
    cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
    T = lambda x, y: ((PLAN_CX + (x - cx) * sc) * K, (PLAN_CY + (y - cy) * sc) * K)
    W = SIZE * K
    # толстые: маска стен в координатах значка
    M = np.float32([[sc * K / R, 0, T(CLIP[0], 0)[0]], [0, sc * K / R, T(0, CLIP[1])[1]]])
    thick = cv2.warpAffine(walls, M, (W, W), flags=cv2.INTER_AREA)
    thick = np.where(thick > 100, 255, 0).astype(np.uint8)
    m = Image.fromarray(thick)
    dr = ImageDraw.Draw(m)
    for x0, y0, x1, y1 in PARTITION:
        (a, b), (c, d) = T(x0, y0), T(x1, y1)
        dr.rectangle([a, b, c, d], fill=255)
    for (xa, ya), (xb, yb) in glass_runs(walls):
        dr.line([T(xa, ya), T(xb, yb)], fill=255, width=round(GLASS_W * K))
    print(f"план {bx1 - bx0:.0f}×{by1 - by0:.0f} pt = {(bx1 - bx0) * PT_M:.2f}×{(by1 - by0) * PT_M:.2f} м, "
          f"масштаб {sc:.3f} px/pt = {sc / PT_M:.1f} px/м")
    return m, dict(cx=cx, cy=cy, sc=sc)


def icon(mask, bg, ink, light):
    W = SIZE * K
    body, lines = (ink, bg) if light else (bg, ink)
    im = Image.new("RGB", (W, W), body)
    dr = ImageDraw.Draw(im)
    if light:
        dr.rectangle([0, 0, W, RULE_Y[0] * K], fill=bg)
    dr.rounded_rectangle([BORDER / 2 * K, BORDER / 2 * K, W - BORDER / 2 * K, W - BORDER / 2 * K],
                         radius=(RADIUS - BORDER / 2) * K, outline=ink, width=BORDER * K)
    dr.rectangle([0, RULE_Y[0] * K, W, RULE_Y[1] * K], fill=ink)
    text_centered(dr, TITLE_TOP, TITLE, ink)
    im.paste(lines, (0, 0, W, W), mask)
    text_centered(dr, NUM_TOP, LABEL, lines)
    a = Image.new("L", (W, W), 0)
    ImageDraw.Draw(a).rounded_rectangle([0, 0, W - 1, W - 1], radius=RADIUS * K, fill=255)
    out = im.convert("RGBA")
    out.putalpha(a)
    return out.resize((SIZE, SIZE), Image.LANCZOS)


def mirror(im, bg, ink):
    a = np.array(im).astype(np.int16)
    s = np.array(Image.new("RGB", (1, 1), bg).getpixel((0, 0)), np.int16) + \
        np.array(Image.new("RGB", (1, 1), ink).getpixel((0, 0)), np.int16)
    a[:, :, :3] = np.clip(s - a[:, :, :3], 0, 255)
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def main():
    pdf, out = sys.argv[1], Path(sys.argv[2])
    bg, ink = (sys.argv[3], sys.argv[4]) if len(sys.argv) > 4 else ("#3a2e30", "#c2a182")
    name = sys.argv[5] if len(sys.argv) > 5 else "nurafshon"
    out.mkdir(parents=True, exist_ok=True)
    mask, info = plan(pymupdf.open(pdf))
    dark, light = icon(mask, bg, ink, False), icon(mask, bg, ink, True)
    dark.save(out / f"{name}-dark.png", optimize=True)
    light.save(out / f"{name}-light.png", optimize=True)
    mirror(dark, bg, ink).save(out / f"{name}-full.png", optimize=True)
    mirror(light, bg, ink).save(out / f"{name}-head.png", optimize=True)
    print("значки:", ", ".join(f"{name}-{s}.png" for s in ("dark", "light", "head", "full")), "→", out)


if __name__ == "__main__":
    main()
