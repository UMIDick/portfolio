"""Картинки альбома 3D-макетов: доска = заголовок, подзаголовок и 1–3 снимка в ряд с подписями.
Запуск: python album_3d.py <spec.json>; spec — [{"head", "sub", "out", "images": [[png, подпись], ...]}]."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

UI = "C:/Windows/Fonts/segoeui.ttf"
UIB = "C:/Windows/Fonts/segoeuib.ttf"
BG = (22, 22, 26)
FG = (233, 233, 237)
MUTED = (160, 160, 170)
ACC = (139, 161, 198)


def font(size, bold=False):
    return ImageFont.truetype(UIB if bold else UI, size)


def board(head, sub, images, out, W=2400):
    pad, gap, top, cap = 80, 40, 240, 70
    ims = []
    for p, _ in images:
        s = Image.open(p)
        if s.mode in ("RGBA", "LA", "P"):  # прозрачные углы иконки — на фон доски
            s = s.convert("RGBA")
            bg = Image.new("RGBA", s.size, BG + (255,))
            s = Image.alpha_composite(bg, s)
        ims.append(s.convert("RGB"))
    # Общая высота: снимки в ряд по ширине
    avail = W - 2 * pad - gap * (len(ims) - 1)
    h = min(1500, int(avail / sum(i.width / i.height for i in ims)))
    H = top + h + cap + 60
    im = Image.new("RGB", (W, H), BG)
    dr = ImageDraw.Draw(im)
    dr.text((pad, 56), head, font=font(60, True), fill=FG)
    dr.text((pad, 144), sub, font=font(34), fill=MUTED)
    x = pad + (avail - sum(round(i.width * h / i.height) for i in ims)) // 2
    for i, (s, (_, caption)) in enumerate(zip(ims, images)):
        w = round(s.width * h / s.height)
        im.paste(s.resize((w, h), Image.LANCZOS), (x, top))
        dr.text((x, top + h + 14), caption, font=font(32), fill=FG)
        x += w + gap
    im.save(out, quality=90)
    print(out, W, H)


if __name__ == "__main__":
    for b in json.load(open(sys.argv[1], encoding="utf-8")):
        board(b["head"], b["sub"], b["images"], Path(b["out"]))
