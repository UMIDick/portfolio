"""Заменить «—» внизу значка на диапазон листов — тем же способом, что make_icons.py (GOST_A, высота 48 px, верх цифр y 1078)."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONT = r"C:/Claude/portfolio/site/public/fonts/GOST_A.ttf"
SIZE, K, FONT_SIZE, TRACK, NUM_TOP = 1189, 2, 69, 1.6, 1078
BOX = (300, 1040, 890, 1160)  # прямоугольник с «—» (внутри рамки, вне скруглений)

COLORS = {"datacentr": ((26, 42, 58), (139, 161, 198)), "nukus": ((58, 46, 48), (194, 161, 130))}

def S(v): return round(v * K)

def relabel(path: Path, label: str):
    im = Image.open(path).convert("RGBA")
    # цвета значков (make_icons.py COLORS): тёмный — фон bg, линии ink; светлый — наоборот
    bg, fg = COLORS[path.stem.split("-")[0]]
    body, ink = (fg, bg) if path.stem.endswith("light") else (bg, fg)
    w, h = BOX[2] - BOX[0], BOX[3] - BOX[1]
    patch = Image.new("RGB", (S(w), S(h)), body)
    dr = ImageDraw.Draw(patch)
    font = ImageFont.truetype(FONT, S(FONT_SIZE))
    widths = [dr.textlength(ch, font=font) for ch in label]
    total = sum(widths) + S(TRACK) * (len(label) - 1)
    x = S(SIZE) / 2 - total / 2 - S(BOX[0])
    y = S(NUM_TOP - BOX[1]) - font.getbbox("М", anchor="la")[1]
    for ch, cw in zip(label, widths):
        dr.text((x, y), ch, font=font, fill=ink, anchor="la")
        x += cw + S(TRACK)
    patch = patch.resize((w, h), Image.LANCZOS).convert("RGBA")
    im.paste(patch, BOX[:2])
    im.save(path, optimize=True)
    print(path.name, label, "фон", body, "линии", ink)

for p in sys.argv[2:]:
    relabel(Path(p), sys.argv[1])
