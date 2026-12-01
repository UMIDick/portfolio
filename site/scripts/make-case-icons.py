"""Иконки проектов-кейсов в стиле icons/flat-*.png (1189 px, скругление 192 px).

Тёмная: фон проекта, обводка и линии цветом ink, шапка с названием над чертой, подпись внизу.
Светлая: фон ink, шапка тёмная, линии тёмные.
Datacentr — развёртка кассеты АКП с отгибами, зацепами и трассой «платы»; Nukus — башня в аксонометрии
с сеткой кассет. Рисуется в 2× и уменьшается — края сглажены.

Запуск: python scripts/make-case-icons.py   (нужен Pillow)
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SITE = Path(__file__).resolve().parent.parent
FONT = SITE / "public" / "fonts" / "GOST_A.ttf"
OUT = SITE / "public" / "icons"

SIZE = 1189
K = 2  # сглаживание
RADIUS = 192
BORDER = 7
HEADER = 197  # низ шапки, черта 197–204
RULE = 7

PROJECTS = {
    "datacentr": {"title": "DATACENTR", "label": "АКП · 2026", "bg": "#23272d", "ink": "#7cbcd0"},
    "nukus": {"title": "NUKUS TOWERS", "label": "НВФ · 2026", "bg": "#2a2826", "ink": "#d4b98c"},
}


def s(v: float) -> int:
    return round(v * K)


def text_centered(d: ImageDraw.ImageDraw, cy: float, text: str, size: int, fill: str, tracking: float = 0.06) -> None:
    font = ImageFont.truetype(str(FONT), s(size))
    widths = [d.textlength(ch, font=font) for ch in text]
    gap = s(size) * tracking
    total = sum(widths) + gap * (len(text) - 1)
    x = s(SIZE) / 2 - total / 2
    for ch, w in zip(text, widths):
        d.text((x, s(cy)), ch, font=font, fill=fill, anchor="lm")
        x += w + gap


def line(d: ImageDraw.ImageDraw, pts, color: str, width: float) -> None:
    d.line([(s(x), s(y)) for x, y in pts], fill=color, width=s(width), joint="curve")


def dashed(d: ImageDraw.ImageDraw, a, b, color: str, width: float, dash=22, gap=14) -> None:
    (x0, y0), (x1, y1) = a, b
    length = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
    t = 0.0
    while t < length:
        t1 = min(t + dash, length)
        line(d, [(x0 + (x1 - x0) * t / length, y0 + (y1 - y0) * t / length),
                 (x0 + (x1 - x0) * t1 / length, y0 + (y1 - y0) * t1 / length)], color, width)
        t += dash + gap


def cassette(d: ImageDraw.ImageDraw, c: str) -> None:
    """Развёртка кассеты: лицо, четыре отгиба с вырезами в углах, зацепы, линии гиба, трасса «платы»."""
    x0, x1, y0, y1, f = 420, 770, 360, 860, 78  # лицо и глубина отгиба
    tabs = (450, 610, 770)  # зацепы на боковых отгибах (верх зацепа)
    pts = [(x0, y0 - f), (x1, y0 - f), (x1, y0), (x1 + f, y0)]
    for t in tabs:
        pts += [(x1 + f, t), (x1 + f + 34, t + 10), (x1 + f + 34, t + 48), (x1 + f, t + 58)]
    pts += [(x1 + f, y1), (x1, y1), (x1, y1 + f), (x0, y1 + f), (x0, y1), (x0 - f, y1)]
    for t in reversed(tabs):
        pts += [(x0 - f, t + 58), (x0 - f - 34, t + 48), (x0 - f - 34, t + 10), (x0 - f, t)]
    pts += [(x0 - f, y0), (x0, y0), (x0, y0 - f)]
    line(d, pts, c, 7)
    for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
        dashed(d, a, b, c, 3.5)
    # трасса «платы»: полоса с изломом и площадка
    line(d, [(x0 + 1, 760), (520, 760), (600, 680), (600, 520)], c, 5)
    cx, cy, r = 600, 478, 40
    d.ellipse([s(cx - r), s(cy - r), s(cx + r), s(cy + r)], outline=c, width=s(5))
    line(d, [(x1 - 1, 600), (690, 600), (650, 560)], c, 5)
    cx, cy, r = 642, 552, 11
    d.ellipse([s(cx - r), s(cy - r), s(cx + r), s(cy + r)], fill=c)


def tower(d: ImageDraw.ImageDraw, c: str) -> None:
    """Башня в изометрии: две грани с сеткой этажей и швов кассет, надстройка на кровле."""
    fx, fy, a, h = 595, 1010, 180, 560
    dx, dy = a * 0.866, a * 0.5
    F, L, R = (fx, fy), (fx - dx, fy - dy), (fx + dx, fy - dy)
    Ft, Lt, Rt, Bt = (fx, fy - h), (fx - dx, fy - dy - h), (fx + dx, fy - dy - h), (fx, fy - 2 * dy - h)
    floors = 25
    for i in range(1, floors):
        y = h * i / floors
        line(d, [(L[0], L[1] - y), (F[0], F[1] - y), (R[0], R[1] - y)], c, 2.6)
    for j in range(1, 6):
        t = j / 6
        for P in (L, R):
            x = F[0] + (P[0] - F[0]) * t
            y = F[1] + (P[1] - F[1]) * t
            line(d, [(x, y), (x, y - h)], c, 2.6)
    line(d, [L, F, R, Rt, Bt, Lt, L], c, 7)
    line(d, [Lt, Ft, Rt], c, 7)
    line(d, [F, Ft], c, 7)
    # надстройка
    b, hb = 62, 46
    bx, by = 595, fy - h - dy + b * 0.5
    bdx, bdy = b * 0.866, b * 0.5
    bF, bL, bR = (bx, by), (bx - bdx, by - bdy), (bx + bdx, by - bdy)
    line(d, [bL, (bL[0], bL[1] - hb), (bx, by - 2 * bdy - hb), (bR[0], bR[1] - hb), bR, bF, bL], c, 5)
    line(d, [(bL[0], bL[1] - hb), (bx, by - hb), (bR[0], bR[1] - hb)], c, 5)
    line(d, [bF, (bx, by - hb)], c, 5)


def icon(slug: str, light: bool) -> Image.Image:
    p = PROJECTS[slug]
    bg, ink = p["bg"], p["ink"]
    body, lines = (ink, bg) if light else (bg, ink)
    im = Image.new("RGB", (s(SIZE), s(SIZE)), body)
    d = ImageDraw.Draw(im)
    if light:
        d.rectangle([0, 0, s(SIZE), s(HEADER)], fill=bg)
    else:
        d.rounded_rectangle([s(BORDER / 2), s(BORDER / 2), s(SIZE - BORDER / 2), s(SIZE - BORDER / 2)],
                            radius=s(RADIUS - BORDER / 2), outline=ink, width=s(BORDER))
    d.rectangle([0, s(HEADER), s(SIZE), s(HEADER + RULE)], fill=ink)
    text_centered(d, 108, p["title"], 66, ink, 0.08)
    (cassette if slug == "datacentr" else tower)(d, lines)
    text_centered(d, 1098, p["label"], 56, lines, 0.06)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s(SIZE) - 1, s(SIZE) - 1], radius=s(RADIUS), fill=255)
    out = im.convert("RGBA")
    out.putalpha(mask)
    return out.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> None:
    for slug in PROJECTS:
        for light in (False, True):
            path = OUT / f"{slug}-{'light' if light else 'dark'}.png"
            icon(slug, light).save(path, optimize=True)
            print(path.name)


if __name__ == "__main__":
    main()
