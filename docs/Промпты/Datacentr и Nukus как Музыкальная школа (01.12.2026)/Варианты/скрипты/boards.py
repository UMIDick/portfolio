"""Картинки альбома: доска значков (3 варианта рядом) и контакт-листы наборов листов."""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

UI = "C:/Windows/Fonts/segoeui.ttf"
UIB = "C:/Windows/Fonts/segoeuib.ttf"
BG = (22, 22, 26)
FG = (233, 233, 237)
MUTED = (160, 160, 170)
ACCENT = {"datacentr": (139, 161, 198), "nukus": (194, 161, 130)}


def font(size, bold=False):
    return ImageFont.truetype(UIB if bold else UI, size)


def wrap(dr, text, f, width):
    out, line = [], ""
    for w in text.split():
        t = (line + " " + w).strip()
        if dr.textlength(t, font=f) <= width:
            line = t
        else:
            out.append(line)
            line = w
    if line:
        out.append(line)
    return out


def icon_board(slug, head, sub, items, icons_dir: Path, out: Path):
    """items: [(буква, имя файла без -dark/-light, подпись)]"""
    W, H = 2400, 1340
    im = Image.new("RGB", (W, H), BG)
    dr = ImageDraw.Draw(im)
    acc = ACCENT[slug]
    dr.text((80, 60), head, font=font(64, True), fill=FG)
    dr.text((80, 150), sub, font=font(36), fill=MUTED)
    col_w = (W - 160) // 3
    big = 660
    for i, (letter, name, caption) in enumerate(items):
        x0 = 80 + i * col_w
        cx = x0 + col_w // 2
        dark = Image.open(icons_dir / f"{name}-dark.png").convert("RGBA").resize((big, big), Image.LANCZOS)
        im.paste(dark, (cx - big // 2, 240), dark)
        light = Image.open(icons_dir / f"{name}-light.png").convert("RGBA").resize((250, 250), Image.LANCZOS)
        ly = 240 + big + 40
        im.paste(light, (cx - big // 2, ly), light)
        tx = cx - big // 2 + 250 + 36
        dr.text((tx, ly - 6), letter, font=font(84, True), fill=acc)
        f = font(34)
        yy = ly + 104
        for line in wrap(dr, caption, f, big - 250 - 36):
            dr.text((tx, yy), line, font=f, fill=FG)
            yy += 46
        dr.text((cx - big // 2, ly + 262), "светлая — при наведении", font=font(26), fill=MUTED)
    im.save(out, quality=92)
    print(out)


def sheet_board(slug, head, sub, sheets, out: Path, cols=4):
    """sheets: [(png, номер, название)] — превью в ряд с номером и названием."""
    W = 2400
    pad, gap = 80, 36
    cw = (W - 2 * pad - gap * (cols - 1)) // cols
    ch = round(cw * 2122 / 3000)
    rows = (len(sheets) + cols - 1) // cols
    cap_h = 120
    H = 250 + rows * (ch + cap_h + gap) + 40
    im = Image.new("RGB", (W, H), BG)
    dr = ImageDraw.Draw(im)
    acc = ACCENT[slug]
    dr.text((pad, 60), head, font=font(60, True), fill=FG)
    dr.text((pad, 148), sub, font=font(34), fill=MUTED)
    for i, sh in enumerate(sheets):
        png, num, title = sh[:3]
        flag = sh[3] if len(sh) > 3 else ""
        r, c = divmod(i, cols)
        x = pad + c * (cw + gap)
        y = 250 + r * (ch + cap_h + gap)
        dr.rectangle([x, y, x + cw, y + ch], fill=(245, 245, 245))
        if png and Path(png).exists():
            s = Image.open(png).convert("RGB")
            s.thumbnail((cw - 8, ch - 8), Image.LANCZOS)
            im.paste(s, (x + (cw - s.width) // 2, y + (ch - s.height) // 2))
        else:
            dr.text((x + 24, y + ch // 2 - 24), "нет источника", font=font(34, True), fill=(170, 50, 50))
        if flag:
            f2 = font(26, True)
            tw = dr.textlength(flag, font=f2)
            dr.rectangle([x, y + ch - 46, x + tw + 28, y + ch], fill=(190, 45, 45))
            dr.text((x + 14, y + ch - 42), flag, font=f2, fill=(255, 255, 255))
        dr.text((x, y + ch + 10), str(num), font=font(34, True), fill=acc)
        nx = x + dr.textlength(str(num), font=font(34, True)) + 14
        f = font(28)
        lines = wrap(dr, title, f, cw - (nx - x))
        yy = y + ch + 14
        for line in lines[:2]:
            dr.text((nx, yy), line, font=f, fill=FG)
            yy += 36
    im.save(out, quality=90)
    print(out, W, H)


if __name__ == "__main__":
    spec = json.load(open(sys.argv[1], encoding="utf-8"))
    for b in spec:
        if b["type"] == "icons":
            icon_board(b["slug"], b["head"], b["sub"], b["items"], Path(b["icons"]), Path(b["out"]))
        else:
            sheet_board(b["slug"], b["head"], b["sub"], b["sheets"], Path(b["out"]), b.get("cols", 4))
