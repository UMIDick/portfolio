"""Лист кадров из экранной записи step3-shots.mjs: кадры ближе всего к заданным моментам, с подписью времени.

python filmstrip.py <папка кадров> <out.jpg> --times 0,300,600 [--crop x,y,w,h] [--cols 4] [--width 640] [--title "…"]
Без --times — печатает паузы записи дольше 120 мс (кадров не было: страница не рисовала).
"""
import argparse
import os

from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("frames")
ap.add_argument("out", nargs="?")
ap.add_argument("--times")
ap.add_argument("--crop")
ap.add_argument("--cols", type=int, default=4)
ap.add_argument("--width", type=int, default=640)
ap.add_argument("--title", default="")
a = ap.parse_args()

files = sorted(f for f in os.listdir(a.frames) if f.endswith(".jpg"))
ts = [int(f[:-4]) for f in files]
gaps = [(ts[i - 1], ts[i] - ts[i - 1]) for i in range(1, len(ts)) if ts[i] - ts[i - 1] > 120]
print(f"{len(ts)} кадров, 0–{ts[-1]} мс; паузы > 120 мс:", ", ".join(f"{t} (+{g})" for t, g in gaps) or "нет")
if not a.times:
    raise SystemExit

FONT = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 22)
want = [int(x) for x in a.times.split(",")]
crop = tuple(int(v) for v in a.crop.split(",")) if a.crop else None
tiles = []
for t in want:
    i = min(range(len(ts)), key=lambda k: abs(ts[k] - t))
    im = Image.open(os.path.join(a.frames, files[i])).convert("RGB")
    if crop:
        x, y, w, h = crop
        im = im.crop((x, y, x + w, y + h))
    im = im.resize((a.width, round(im.height * a.width / im.width)), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 120, 32), fill=(0, 0, 0))
    d.text((8, 4), f"{ts[i] / 1000:.2f} с", fill=(255, 255, 255), font=FONT)
    tiles.append(im)

cols = min(a.cols, len(tiles))
rows = (len(tiles) + cols - 1) // cols
tw, th = tiles[0].size
pad, head = 8, 44 if a.title else 0
sheet = Image.new("RGB", (cols * tw + (cols + 1) * pad, rows * th + (rows + 1) * pad + head), (18, 18, 22))
if a.title:
    ImageDraw.Draw(sheet).text((pad, 10), a.title, fill=(233, 233, 237), font=ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 26))
for k, im in enumerate(tiles):
    r, c = divmod(k, cols)
    sheet.paste(im, (pad + c * (tw + pad), head + pad + r * (th + pad)))
sheet.save(a.out, quality=88)
print("лист", a.out, sheet.size)
