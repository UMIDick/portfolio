"""Лист сравнения: ряд карточек из снимков variant-shots.mjs, варианты один под другим, с подписью.
python compare.py <папка снимков>   -> «09 сравнение — в покое.png», «10 сравнение — под курсором.png»"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = r"C:/Windows/Fonts/segoeui.ttf"  # у GOST_A нет «—» и «★»
SYM = r"C:/Windows/Fonts/seguisym.ttf"  # «★»
CROP = (236, 452, 1684, 748)  # ряд карточек на снимке 1920×1080 (с запасом на подъём под курсором)
ROWS = [("сейчас", "сейчас"), ("а", "вариант а — вся карточка в цвете"), ("б", "вариант б ★ — цветная шапка, тело тёмное"),
        ("в", "вариант в — тёмная шапка, тело в цвете")]
BG = (22, 22, 30)


def text(dr, xy, s, font, sym, fill):
    """Строка с «★»: звезда — шрифтом символов, остальное — основным."""
    x, y = xy
    for i, part in enumerate(s.split("★")):
        if i:
            dr.text((x, y), "★", font=sym, fill=fill)
            x += dr.textlength("★", font=sym)
        dr.text((x, y), part, font=font, fill=fill)
        x += dr.textlength(part, font=font)


def main():
    d = Path(sys.argv[1])
    font = ImageFont.truetype(FONT, 30)
    sym = ImageFont.truetype(SYM, 30)
    for odd, title, out in ((True, "в покое", "09 сравнение — в покое.png"), (False, "под курсором Datacentr", "10 сравнение — под курсором.png")):
        w, h = CROP[2] - CROP[0], CROP[3] - CROP[1]
        pad, lab = 24, 56
        sheet = Image.new("RGB", (w + 2 * pad, 70 + len(ROWS) * (h + lab) + pad), BG)
        dr = ImageDraw.Draw(sheet)
        text(dr, (pad, 18), f"Зеркальные цвета Datacentr и Nukus — {title}", font, sym, (233, 233, 237))
        y = 70
        for i, (key, label) in enumerate(ROWS):
            n = i * 2 + (1 if odd else 2)
            src = next(d.glob(f"{n:02d} *.png"))
            text(dr, (pad, y + 10), label, font, sym, (192, 138, 165) if key == "б" else (170, 170, 185))
            sheet.paste(Image.open(src).convert("RGB").crop(CROP), (pad, y + lab))
            y += h + lab
        sheet.save(d / out, optimize=True)
        print(out, sheet.size)


if __name__ == "__main__":
    main()
