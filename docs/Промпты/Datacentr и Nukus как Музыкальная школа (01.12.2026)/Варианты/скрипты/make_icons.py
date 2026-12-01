"""Значки-варианты Datacentr и Nukus в стиле site/public/icons/school-*.png.

1189 px, скруглённый квадрат (радиус 192), рамка 6 px, название сверху (GOST Type A, высота букв 48 px),
черта под ним (y 198–203), план этажа тонкой линией (стены толще, перегородки тоньше), внизу номера листов.
Тёмная: фон проекта, линии светлые. Светлая: тело светлое, шапка тёмная, линии тёмные.

Геометрия — из DXF (выгрузка DWG через accoreconsole, см. dwg2dxf.ps1), расплющенных flat.py в .pkl
(слой -> [(тип, заливка, [(x, y), ...])]). Стены — заливки (HATCH) в реальную толщину, затем расширение
до нужной толщины линии: толстые (> THIN_M) сильнее, тонкие перегородки слабее.

Запуск: python make_icons.py <папка с .pkl> <папка вывода> [вариант ...]
"""
from __future__ import annotations

import math
import pickle
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont
from shapely.geometry import Polygon

FONT = Path(r"C:/Claude/portfolio/site/public/fonts/GOST_A.ttf")
SIZE = 1189
K = 2
RADIUS = 192
BORDER = 6          # рамка: строки 1–6 у образца
RULE_Y = (198, 204)  # черта под названием
FONT_SIZE = 69       # высота прописных 48 px, как у образца
TRACK = 1.6          # разрядка, px
TITLE_TOP = 85       # верх прописных у названия
NUM_TOP = 1078       # верх цифр внизу
PLAN_CX, PLAN_CY = 594, 668
PLAN_W, PLAN_H = 800, 690

COLORS = {
    # как у живых значков: башня (tower-*.png) и квартира (flat-*.png)
    "datacentr": ("#1a2a3a", "#8ba1c6"),
    "nukus": ("#3a2e30", "#c2a182"),
}


def S(v: float) -> int:
    return round(v * K)


# ---------- геометрия ----------

def load(pkl: Path) -> dict:
    return pickle.load(open(pkl, "rb"))


def items(d: dict, layers, kind: str | None = None):
    for l in layers:
        for t, fill, pts in d.get(l, []):
            if kind == "fill" and not fill:
                continue
            if kind == "line" and fill:
                continue
            yield t, fill, pts


def in_box(pts, box):
    if box is None:
        return True
    x0, y0, x1, y1 = box
    return all(x0 <= x <= x1 and y0 <= y <= y1 for x, y in pts)


def thickness(paths) -> float:
    """Толщина стены по заливке: меньшая сторона описанного повёрнутого прямоугольника;
    для Г- и Т-образных кусков (заполняют прямоугольник меньше чем на 60 %) — 2·площадь / периметр."""
    try:
        polys = [Polygon(p) for p in paths if len(p) > 2]
        polys = [p if p.is_valid else p.buffer(0) for p in polys]
        a = sum(p.area for p in polys)
        per = sum(p.length for p in polys)
        if not a:
            return 0
        best = 0.0
        for p in polys:
            r = p.minimum_rotated_rectangle
            xy = list(r.exterior.coords)
            s1 = math.dist(xy[0], xy[1])
            s2 = math.dist(xy[1], xy[2])
            if r.area and p.area / r.area >= 0.6:
                best = max(best, min(s1, s2))
            else:
                best = max(best, 2 * p.area / p.length if p.length else 0)
        return best
    except Exception:
        return 0


class Plan:
    """Набор геометрии варианта в мировых координатах (единицы чертежа)."""

    def __init__(self):
        self.thick: list[list] = []   # заливки толстых стен (списки контуров одной заливки)
        self.thin: list[list] = []    # заливки тонких перегородок
        self.thick_lines: list = []   # линии, которые тоже идут в толстые (контуры стен-линиями)
        self.lines: list[tuple] = []  # (pts, width_px) тонкие линии
        self.extra: list[tuple] = []  # (pts, width_px) линии уже в координатах значка (после fit)

    def all_pts(self):
        for g in self.thick + self.thin:
            for p in g:
                yield from p
        for p in self.thick_lines:
            yield from p
        for p, _ in self.lines:
            yield from p


def rotate_pts(pts, ang, c):
    ca, sa = math.cos(ang), math.sin(ang)
    cx, cy = c
    return [(cx + (x - cx) * ca - (y - cy) * sa, cy + (x - cx) * sa + (y - cy) * ca) for x, y in pts]


def build(cfg) -> Plan:
    d = load(cfg["pkl"])
    box = cfg.get("box")
    unit = cfg["unit"]  # метров в единице чертежа
    pl = Plan()
    # заливки стен -> толстые/тонкие по толщине
    for lay in cfg["walls"]:
        for t, fill, pts in d.get(lay, []):
            pass
    # одна заливка может состоять из нескольких контуров: в pkl они идут подряд с одним типом;
    # flat.py пишет каждый контур отдельно — считаем каждый контур своей заливкой (дыры редки у стен)
    for lay in cfg["walls"]:
        for t, fill, pts in d.get(lay, []):
            if not fill or len(pts) < 3 or not in_box(pts, box):
                continue
            th = thickness([pts]) * unit
            (pl.thin if th < cfg.get("thin_m", 0.13) else pl.thick).append([pts])
    for lay in cfg.get("wall_lines", []):
        for t, fill, pts in d.get(lay, []):
            if fill or not in_box(pts, box):
                continue
            pl.thick_lines.append(pts)
    for lay, w in cfg.get("lines", {}).items():
        for t, fill, pts in d.get(lay, []):
            if fill or not in_box(pts, box):
                continue
            pl.lines.append((pts, w))
    if cfg.get("hook"):
        cfg["hook"](pl, d, cfg)
    return pl


# ---------- значок ----------

def text_centered(dr: ImageDraw.ImageDraw, top: float, text: str, fill: str):
    font = ImageFont.truetype(str(FONT), S(FONT_SIZE))
    widths = [dr.textlength(ch, font=font) for ch in text]
    total = sum(widths) + S(TRACK) * (len(text) - 1)
    x = S(SIZE) / 2 - total / 2
    # смещение верха прописной относительно точки вставки 'la'
    probe = font.getbbox("М", anchor="la")
    y = S(top) - probe[1]
    for ch, w in zip(text, widths):
        dr.text((x, y), ch, font=font, fill=fill, anchor="la")
        x += w + S(TRACK)


def plan_mask(pl: Plan, cfg) -> Image.Image:
    ang = math.radians(cfg.get("rotate", 0.0))
    pts = list(pl.all_pts())
    c = (sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts))
    R = (lambda p: rotate_pts(p, ang, c)) if ang else (lambda p: p)
    rp = R(pts)
    xs = [x for x, _ in rp]
    ys = [y for _, y in rp]
    bx0, bx1, by0, by1 = min(xs), max(xs), min(ys), max(ys)
    if cfg.get("fit_box"):
        bx0, by0, bx1, by1 = cfg["fit_box"]
    pw, ph = cfg.get("plan_wh", (PLAN_W, PLAN_H))
    sc = min(pw / (bx1 - bx0), ph / (by1 - by0))
    cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
    mx = -1 if cfg.get("mirror") else 1

    def T(p):
        return [(S(PLAN_CX + mx * (x - cx) * sc), S(PLAN_CY - (y - cy) * sc)) for x, y in R(p)]

    cfg["_T"] = T
    cfg["_sc"] = sc
    W = S(SIZE)
    # толстые
    m_thick = Image.new("L", (W, W), 0)
    dr = ImageDraw.Draw(m_thick)
    for g in pl.thick:
        for p in g:
            dr.polygon(T(p), fill=255)
    for p in pl.thick_lines:
        dr.line(T(p), fill=255, width=max(1, S(cfg.get("wall_line_w", 1.5))))
    grow = cfg.get("grow_thick", 2.5)
    if grow > 0:
        m_thick = m_thick.filter(ImageFilter.MaxFilter(2 * S(grow) + 1))
    # тонкие
    m_thin = Image.new("L", (W, W), 0)
    dr = ImageDraw.Draw(m_thin)
    for g in pl.thin:
        for p in g:
            dr.polygon(T(p), fill=255)
    gt = cfg.get("grow_thin", 0.75)
    if gt > 0:
        m_thin = m_thin.filter(ImageFilter.MaxFilter(2 * S(gt) + 1))
    dr = ImageDraw.Draw(m_thin)
    for p, w in pl.lines:
        q = T(p)
        if len(q) >= 2:
            dr.line(q, fill=255, width=max(1, S(w)), joint="curve")
    for p, w in pl.extra:
        dr.line([(S(x), S(y)) for x, y in p], fill=255, width=max(1, S(w)))
    if cfg.get("extra_hook"):
        cfg["extra_hook"](dr, T, sc, cfg)
    return ImageChops.lighter(m_thick, m_thin)


def icon(cfg, light: bool, mask: Image.Image) -> Image.Image:
    bg, ink = COLORS[cfg["slug"]]
    W = S(SIZE)
    body, lines = (ink, bg) if light else (bg, ink)
    im = Image.new("RGB", (W, W), body)
    dr = ImageDraw.Draw(im)
    if light:
        dr.rectangle([0, 0, W, S(RULE_Y[0])], fill=bg)
    dr.rounded_rectangle([S(BORDER / 2), S(BORDER / 2), W - S(BORDER / 2), W - S(BORDER / 2)],
                         radius=S(RADIUS - BORDER / 2), outline=ink, width=S(BORDER))
    dr.rectangle([0, S(RULE_Y[0]), W, S(RULE_Y[1])], fill=ink)
    text_centered(dr, TITLE_TOP, cfg["title"], ink)
    im.paste(lines, (0, 0, W, W), mask)
    label = cfg.get("label", "—")
    if label == "—":  # в GOST_A нет длинного тире — рисуем полоску толщиной со штрих шрифта
        cy, half, t = NUM_TOP + 24, 26, 2.6
        dr.rectangle([S(SIZE / 2 - half), S(cy - t), S(SIZE / 2 + half), S(cy + t)], fill=lines)
    else:
        text_centered(dr, NUM_TOP, label, lines)
    a = Image.new("L", (W, W), 0)
    ImageDraw.Draw(a).rounded_rectangle([0, 0, W - 1, W - 1], radius=S(RADIUS), fill=255)
    out = im.convert("RGBA")
    out.putalpha(a)
    return out.resize((SIZE, SIZE), Image.LANCZOS)


def render(cfg, out_dir: Path):
    pl = build(cfg)
    mask = plan_mask(pl, cfg)
    for light in (False, True):
        p = out_dir / f"{cfg['name']}-{'light' if light else 'dark'}.png"
        icon(cfg, light, mask).save(p, optimize=True)
        print(p.name, f"толстых {len(pl.thick)}, тонких {len(pl.thin)}, линий {len(pl.lines)}, масштаб {cfg['_sc']:.4f}")
