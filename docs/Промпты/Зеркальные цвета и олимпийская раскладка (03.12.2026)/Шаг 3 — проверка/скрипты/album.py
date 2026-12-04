"""Альбом шага 3 (JPEG для Telegram) из снимков и кадров step3-shots.mjs.

python album.py <папка снимков> <папка кадров> <папка альбома> <снимок «до» главной из шага 1>
"""
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

SHOTS, FRAMES, OUT, HOME_BEFORE = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)
F = lambda s: ImageFont.truetype("C:/Windows/Fonts/arial.ttf", s)
BG, FG, MUTED, ACC = (18, 18, 22), (233, 233, 237), (150, 150, 160), (240, 200, 90)


def frames(run):
    d = os.path.join(FRAMES, run)
    fs = sorted(f for f in os.listdir(d) if f.endswith(".jpg"))
    return [(int(f[:-4]), os.path.join(d, f)) for f in fs]


def at(fr, t):
    return min(fr, key=lambda x: abs(x[0] - t))


def start_3d(run):
    """Момент, когда 3D-макет сменил плоскую иконку (data-model="on", пишет step3-shots.mjs), мс от нажатия."""
    import json
    return json.load(open(os.path.join(FRAMES, run, "meta.json")))["modelOn"]


def tile(path, w, crop=None, label=None):
    im = Image.open(path).convert("RGB")
    if crop:
        im = im.crop(crop)
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    if label:
        d = ImageDraw.Draw(im)
        tw = d.textlength(label, font=F(20)) + 16
        d.rectangle((0, 0, tw, 30), fill=(0, 0, 0))
        d.text((8, 3), label, fill=FG, font=F(20))
    return im


def sheet(title, rows, note=None, pad=12):
    """rows: [(подпись ряда или None, [картинки])]."""
    lw = max((ImageDraw.Draw(Image.new("RGB", (1, 1))).textlength(r[0], font=F(24)) for r in rows if r[0]), default=0)
    lw = int(lw) + 24 if lw else 0
    width = lw + max(sum(i.width for i in ims) + pad * (len(ims) - 1) for _, ims in rows) + pad * 2
    head = 64 + (34 if note else 0)
    height = head + sum(max(i.height for i in ims) for _, ims in rows) + pad * (len(rows) + 1)
    s = Image.new("RGB", (width, height), BG)
    d = ImageDraw.Draw(s)
    d.text((pad, 14), title, fill=FG, font=F(34))
    if note:
        d.text((pad, 62), note, fill=MUTED, font=F(22))
    y = head + pad
    for lab, ims in rows:
        if lab:
            d.text((pad, y + max(i.height for i in ims) // 2 - 14), lab, fill=ACC, font=F(24))
        x = pad + lw
        for im in ims:
            s.paste(im, (x, y))
            x += im.width + pad
        y += max(i.height for i in ims) + pad
    return s


def save(s, name):
    p = os.path.join(OUT, name)
    s.save(p, quality=88)
    print(name, s.size)


shot = lambda n: os.path.join(SHOTS, n)

# 01 Главная до / после
save(sheet("Главная, 1920×1080: до и после", [(None, [
    tile(HOME_BEFORE, 940, label="До: 5 карточек в ряд, прежние значки"),
    tile(shot("после главная 1920.png"), 940, label="После: 3 + 2, зеркальные значки (вариант б)")])]),
    "01 Главная — до и после.jpg")

# 02 Под курсором
GRID = (440, 150, 1480, 950)
save(sheet("Под курсором — вся карточка в цвете", [(None, [
    tile(shot("после главная — под курсором datacentr.png"), 940, GRID, "Datacentr"),
    tile(shot("после главная — под курсором nukus.png"), 940, GRID, "Nukus")])]),
    "02 Главная — под курсором.jpg")

# 03, 04 Открытие проекта: до / после
CROP = (250, 40, 1330, 940)   # перелёт: главная → страница
CARD = (370, 60, 830, 480)    # карточка на странице
for n, slug, title in [("03", "datacentr", "Datacentr"), ("04", "nukus", "Nukus")]:
    rows = []
    for run in ["до", "после"]:
        fr = frames(f"{run} {slug} open")
        t0 = start_3d(f"{run} {slug} open")
        print(slug, run, "3D с", t0, "мс")
        ims = [tile(at(fr, t)[1], 300, CROP, f"{at(fr, t)[0] / 1000:.2f} с · перелёт") for t in (450, 800)]
        ims += [tile(at(fr, t)[1], 300, CARD, f"{at(fr, t)[0] / 1000:.2f} с · {lab}") for t, lab in
                [(t0 - 80, "плоская"), (t0 + 480, "шапка гаснет"), (t0 + 620, "шапка гаснет"), (t0 + 760, "шапка гаснет"),
                 (t0 + 1100, "легла"), (fr[-1][0], "здание")]]
        rows.append((run.capitalize(), ims))
    save(sheet(f"{title}: переход с главной и «укладка» в 3D", rows,
               "Карточка летит с главной на страницу; пока она ложится, цветная шапка плавно гаснет; дальше «печатается» здание"),
         f"{n} {title} — открытие, до и после.jpg")

# 05 Страницы до / после
save(sheet("Страницы Datacentr и Nukus: до и после (через 9 с после перехода)", [
    ("Datacentr", [tile(shot("до datacentr — страница.png"), 760, label="До"), tile(shot("после datacentr — страница.png"), 760, label="После")]),
    ("Nukus", [tile(shot("до nukus — страница.png"), 760, label="До"), tile(shot("после nukus — страница.png"), 760, label="После")])],
    "Готовая страница не изменилась: 3D-макет, лента листов, подписи — как были"),
    "05 Страницы Datacentr и Nukus — до и после.jpg")

# 06 Возврат на главную
rows = []
for slug, title in [("datacentr", "Datacentr"), ("nukus", "Nukus")]:
    fr = frames(f"после {slug} close")
    ts = [(100, "разборка"), (750, "карточка плоская"), (1250, "шапка вернулась"), (1900, "перелёт"), (fr[-1][0], "на месте")]
    rows.append((title, [tile(at(fr, t)[1], 400, None, f"{at(fr, t)[0] / 1000:.2f} с · {lab}") for t, lab in ts]))
save(sheet("«← Портфолио»: возврат на главную", rows,
           "Здание разбирается, карточка ложится плоско, шапка снова цветная — и карточка улетает на своё место"),
     "06 Возврат на главную.jpg")

# 07 Обложка и соседи
save(sheet("Второй экран: планшет и соседние проекты — как были", [(None, [
    tile(shot("после datacentr — обложка и соседи.png"), 940, label="Datacentr"),
    tile(shot("после nukus — обложка и соседи.png"), 940, label="Nukus")])]),
    "07 Обложка и соседи.jpg")

# 08 Остальные проекты
save(sheet("Школа, башня, квартира — без изменений", [(None, [
    tile(shot(f"после {s} — страница.png"), 630, label=t) for s, t in [("school", "Музыкальная школа"), ("tower", "Дом повышенной этажности"), ("flat", "Двухкомнатная квартира")]])]),
    "08 Школа, башня, квартира.jpg")
