# Сетка снимков: экран проектов (или другая страница) в 8 размерах окна. python contact.py <fitDir> <suffix> <out.jpg> <title>
import sys
from PIL import Image, ImageDraw, ImageFont

fit, suffix, out, title = sys.argv[1:5]
sizes = [("acer150", "1280×548"), ("hd", "1366×620"), ("fhd125", "1536×700"), ("mac", "1440×760"),
         ("fhd100", "1920×950"), ("qhd", "2560×1300"), ("small", "1024×640"), ("narrow-low", "900×520")]
cw, ch, pad, top = 900, 0, 24, 90
cells = []
for tag, label in sizes:
    im = Image.open(f"{fit}/{tag}{suffix}.jpg").convert("RGB")
    h = round(im.height * cw / im.width)
    cells.append((im.resize((cw, h), Image.LANCZOS), label))
rows = [cells[i:i + 2] for i in range(0, len(cells), 2)]
lab = 40
H = top + sum(max(c[0].height for c in r) + lab + pad for r in rows) + pad
W = 2 * cw + 3 * pad
sheet = Image.new("RGB", (W, H), (20, 20, 30))
dr = ImageDraw.Draw(sheet)
try:
    f1 = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 40)
    f2 = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 28)
except OSError:
    f1 = f2 = ImageFont.load_default()
dr.text((pad, 24), title, fill=(233, 233, 237), font=f1)
y = top
for r in rows:
    x = pad
    for im, label in r:
        dr.text((x, y), label, fill=(170, 170, 190), font=f2)
        sheet.paste(im, (x, y + lab))
        x += cw + pad
    y += max(c[0].height for c in r) + lab + pad
sheet.save(out, quality=88)
print(out, sheet.size)
