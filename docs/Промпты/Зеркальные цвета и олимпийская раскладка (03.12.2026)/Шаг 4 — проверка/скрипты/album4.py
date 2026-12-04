"""Альбом шага 4 (JPEG для Telegram) из снимков step4-check.mjs.

python album4.py <папка «Шаг 4 — проверка»> <папка альбома>
Берёт: «снимки до» (сборка 69d2210, TAG=до), «снимки» (после шага 3, до правки крыши, TAG=после),
«снимки шаг4» (итог, TAG=шаг4), «снимки шаг4 поворот» (SPIN — макет за полный оборот).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT, OUT = sys.argv[1:3]
os.makedirs(OUT, exist_ok=True)
F = lambda s: ImageFont.truetype("C:/Windows/Fonts/arial.ttf", s)
BG, FG, MUTED, ACC, RED, GREEN = (18, 18, 22), (233, 233, 237), (150, 150, 160), (240, 200, 90), (255, 70, 70), (90, 220, 120)
D_BEFORE, D_S3, D_AFTER, D_SPIN = (os.path.join(ROOT, d) for d in ("снимки до", "снимки", "снимки шаг4", "снимки шаг4 поворот"))


def p(folder, tag, name):
    return os.path.join(folder, f"{tag} {name}.png")


def tile(path, w, crop=None, label=None, scale_crop=1, bottom=False):
    im = Image.open(path).convert("RGB") if isinstance(path, str) else path
    if crop:
        im = im.crop(tuple(round(v * scale_crop) for v in crop))
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    if label:
        d = ImageDraw.Draw(im)
        tw = d.textlength(label, font=F(20)) + 16
        y = im.height - 30 if bottom else 0
        d.rectangle((0, y, tw, y + 30), fill=(0, 0, 0))
        d.text((8, y + 3), label, fill=FG, font=F(20))
    return im


def sheet(title, rows, note=None, pad=12):
    """rows: [(подпись ряда или None, [картинки])]."""
    lw = max((ImageDraw.Draw(Image.new("RGB", (1, 1))).textlength(r[0], font=F(24)) for r in rows if r[0]), default=0)
    lw = int(lw) + 24 if lw else 0
    width = lw + max(sum(i.width for i in ims) + pad * (len(ims) - 1) for _, ims in rows) + pad * 2
    notes = note.split("\n") if note else []
    head = 64 + 32 * len(notes)
    height = head + sum(max(i.height for i in ims) for _, ims in rows) + pad * (len(rows) + 1)
    s = Image.new("RGB", (width, height), BG)
    d = ImageDraw.Draw(s)
    d.text((pad, 14), title, fill=FG, font=F(34))
    for k, line in enumerate(notes):
        d.text((pad, 62 + 32 * k), line, fill=MUTED, font=F(22))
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
    if s.width > 2560:
        s = s.resize((2560, round(s.height * 2560 / s.width)), Image.LANCZOS)
    s.save(os.path.join(OUT, name), quality=88)
    print(name, s.size)


def meas(folder, tag):
    """Все замеры TAG в папке, по времени: более новый запуск заменяет страницы прежнего."""
    out = {}
    if not os.path.isdir(folder):
        return out
    files = sorted((f for f in os.listdir(folder) if f.startswith(f"{tag} замеры") and f.endswith(".json")),
                   key=lambda f: os.path.getmtime(os.path.join(folder, f)))
    for f in files:
        for size, pages in json.load(open(os.path.join(folder, f), encoding="utf-8")).items():
            out.setdefault(size, {}).update(pages)
    return out


M_AFTER, M_S3, M_SPIN = meas(D_AFTER, "шаг4"), meas(D_S3, "после"), meas(D_SPIN, "шаг4")


def outline(folder, tag, size, slug, m, spin=False):
    """Снимок страницы с контуром макета (красный — заходит на ссылку, зелёный — нет) и рамкой ссылки."""
    base = Image.open(p(folder, tag, f"{size} {slug} 1 первый экран")).convert("RGB")
    B = np.asarray(Image.open(p(folder, tag, f"{size} {slug} 1 первый экран (без 3D)")).convert("RGB")).astype(int)
    files = [p(folder, tag, f"{size} {slug} 1 первый экран")]
    if spin:
        files += sorted(os.path.join(folder, f) for f in os.listdir(folder) if f.startswith(f"{tag} {size} {slug} 1 первый экран — поворот "))
    mask = np.zeros(B.shape[:2], bool)
    for f in files:
        mask |= np.abs(np.asarray(Image.open(f).convert("RGB")).astype(int) - B).sum(axis=2) > 40
    pg = m[size][slug]
    dpr = pg["dpr"]
    bk = pg["back"]
    x0, x1, yb = int((bk["x"] - 6) * dpr), int((bk["x"] + bk["w"] + 6) * dpr), (bk["y"] + bk["h"]) * dpr
    band = mask[:, max(0, x0):x1]
    rows = np.nonzero(band.any(axis=1))[0]
    hit = len(rows) and rows.min() < yb
    # контур маски: пиксели маски с соседом вне маски
    edge = mask & ~(np.roll(mask, 1, 0) & np.roll(mask, -1, 0) & np.roll(mask, 1, 1) & np.roll(mask, -1, 1))
    edge = edge | np.roll(edge, 1, 0) | np.roll(edge, 1, 1)
    im = np.asarray(base).copy() if not spin else (np.asarray(Image.open(p(folder, tag, f"{size} {slug} 1 первый экран (без 3D)")).convert("RGB")) * 0.6).astype(np.uint8)
    if spin:
        im[mask] = (im[mask] * 0.5 + np.array([120, 120, 140]) * 0.5).astype(np.uint8)
    im[edge] = RED if hit else GREEN
    out = Image.fromarray(im)
    d = ImageDraw.Draw(out)
    d.rectangle((bk["x"] * dpr, bk["y"] * dpr, (bk["x"] + bk["w"]) * dpr, yb), outline=ACC, width=max(2, int(2 * dpr)))
    return out, bool(hit), (None if not len(rows) else round(rows.min() / dpr))


HOME = {"1920": "главная 3 проекты", "1366": "главная 3 проекты", "768": "главная 3 projects", "390": "главная 3 projects"}

# 01–04 Главная до / после на всех ширинах
for k, (size, w, note) in enumerate([
        ("1920", 1180, "Ноутбук/монитор 1920×1080: карточка 300 px, два ряда влезают в окно"),
        ("1366", 1180, "Ноутбук 1366×768: карточка 271 px, раздел целиком в окне, без наложений"),
        ("768", 760, "Планшет 768×1024: 3 + 2 было и раньше; теперь порядок, как на ноутбуке, и зеркальные значки"),
        ("390", 420, "Телефон 390×844: одна колонка, карточка 350 px; без наведения видна цветная шапка"),
], start=1):
    a, b = p(D_BEFORE, "до", f"{size} {HOME[size]}"), p(D_AFTER, "шаг4", f"{size} {HOME[size]}")
    if not (os.path.exists(a) and os.path.exists(b)):
        print("нет снимков", size)
        continue
    save(sheet(f"Главная, {size}: до и после", [(None, [tile(a, w, label="До (69d2210)"), tile(b, w, label="После: 3 + 2, зеркальные значки")])], note=note),
         f"0{k} Главная {size} — до и после.jpg")

# 05 Под курсором и контраст
hov = []
for size in ("1920", "1366"):
    lay = (M_AFTER.get(size) or {}).get("главная", None)
    for slug in ("datacentr", "nukus"):
        f = p(D_AFTER, "шаг4", f"{size} главная 3 проекты — под курсором {slug}")
        if os.path.exists(f):
            hov.append((size, slug, f))
if hov:
    rows = []
    for size in ("1920", "1366"):
        ims = []
        for s_, slug, f in hov:
            if s_ != size:
                continue
            im = Image.open(f).convert("RGB")
            W = im.width
            # нижний ряд карточек — нижняя половина окна по центру
            crop = (W * 0.2, im.height * 0.5, W * 0.8, im.height * 0.97) if size == "1920" else (W * 0.22, im.height * 0.5, W * 0.78, im.height * 0.99)
            ims.append(tile(im, 760, crop=crop, label=f"под курсором {slug}", bottom=True))
        if ims:
            rows.append((size, ims))
    save(sheet("Подписи на цветной заливке: в покое и под курсором", rows,
               note="Контраст текста к фону: Datacentr 5,6 : 1, Nukus 5,4 : 1 (норма WCAG AA — 4,5 : 1; у школы 4,5 : 1)\n"
                    "В покое цветная только шапка с названием; под курсором — вся карточка, цвета те же"),
         "05 Подписи и контраст — под курсором.jpg")

# 06–07 Крыша и ссылка «← Портфолио»: до (после шага 3) / после правки
for k, slug in ((6, "datacentr"), (7, "nukus")):
    rows = []
    for size, crop in (("1920", (240, 0, 1140, 480)), ("1366", (60, 0, 900, 470)), ("768", (0, 0, 768, 520))):
        try:
            a, ha, ta = outline(D_S3, "после", size, slug, M_S3)
            b, hb, tb = outline(D_AFTER, "шаг4", size, slug, M_AFTER)
        except (FileNotFoundError, KeyError) as e:
            print("нет", slug, size, e)
            continue
        dpr = M_AFTER[size][slug]["dpr"]
        rows.append((size, [tile(a, 640, crop=crop, scale_crop=dpr, label="До: " + ("заходит на ссылку" if ha else "не заходит"), bottom=True),
                            tile(b, 640, crop=crop, scale_crop=dpr, label="После: " + ("заходит на ссылку" if hb else "не заходит"), bottom=True)]))
    if rows:
        save(sheet(f"{'Datacentr' if slug == 'datacentr' else 'Nukus'}: крыша и ссылка «← Портфолио»", rows,
                   note="Жёлтая рамка — ссылка; контур макета: красный — заходит на неё, зелёный — нет\n"
                        "Пропорции те же, но макет мельче: на 1920 — на 11 %, на 1366 — на ~20 % (вопрос владельцу: оставить так?)"),
             f"0{k} {'Datacentr' if slug == 'datacentr' else 'Nukus'} — крыша и ссылка.jpg")

# 08 Полный оборот макета
if M_SPIN:
    rows = []
    for size, crop in (("1920", (240, 0, 1140, 480)), ("1366", (60, 0, 900, 470)), ("768", (0, 0, 768, 520))):
        ims = []
        for slug in ("datacentr", "nukus", "tower"):
            try:
                im, hit, top = outline(D_SPIN, "шаг4", size, slug, M_SPIN, spin=True)
            except (FileNotFoundError, KeyError):
                continue
            dpr = M_SPIN[size][slug]["dpr"]
            ims.append(tile(im, 520, crop=crop, scale_crop=dpr, label=f"{slug}: " + ("заходит" if hit else "не заходит"), bottom=True))
        if ims:
            rows.append((size, ims))
    if rows:
        save(sheet("Макет вращается: контур за полный оборот (25 положений)", rows,
                   note="Серое — всё, где побывал макет за ~70 с; жёлтая рамка — ссылка «← Портфолио»"),
             "08 Полный оборот — крыша не заходит на ссылку.jpg")

# 09 Телефон: страницы проектов
ims = [tile(p(D_AFTER, "шаг4", f"390 {slug} 1 первый экран"), 300, label=slug)
       for slug in ("school", "tower", "flat", "datacentr", "nukus") if os.path.exists(p(D_AFTER, "шаг4", f"390 {slug} 1 первый экран"))]
ims2 = [tile(p(D_AFTER, "шаг4", f"768 {slug} 1 первый экран"), 300, label=slug)
        for slug in ("school", "tower", "flat", "datacentr", "nukus") if os.path.exists(p(D_AFTER, "шаг4", f"768 {slug} 1 первый экран"))]
if ims:
    save(sheet("Страницы проектов на телефоне и планшете", [("390", ims), ("768", ims2)] if ims2 else [("390", ims)],
               note="Первый экран: макет по центру, заголовок и лента листов без обрезки, горизонтальной прокрутки нет"),
         "09 Телефон и планшет — страницы проектов.jpg")

# 10 Ноутбук: остальные страницы и второй экран
rows = []
for size in ("1920", "1366"):
    ims = [tile(p(D_AFTER, "шаг4", f"{size} {slug} 1 первый экран"), 480, label=slug)
           for slug in ("school", "tower", "flat") if os.path.exists(p(D_AFTER, "шаг4", f"{size} {slug} 1 первый экран"))]
    ims += [tile(p(D_AFTER, "шаг4", f"{size} {slug} 2 обложка и соседи"), 480, label=f"{slug}: второй экран")
            for slug in ("datacentr", "nukus") if os.path.exists(p(D_AFTER, "шаг4", f"{size} {slug} 2 обложка и соседи"))]
    if ims:
        rows.append((size, ims))
if rows:
    save(sheet("Школа, башня, квартира и второй экран Datacentr / Nukus", rows,
               note="Без изменений: обрезок и наложений нет"),
         "10 Остальные страницы — ноутбук.jpg")
