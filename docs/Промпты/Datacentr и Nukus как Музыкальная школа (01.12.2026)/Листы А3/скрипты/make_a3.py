"""Листы А3 3000 × 2122 для ленты: содержимое листа-источника в рамке и штампе как у листов школы.

Шаблон — site/public/projects/school/sheets/05.jpg: рамка ГОСТ, левая графа, штамп внизу справа; поле чертежа
и изменяемые клетки штампа очищаются, свои тексты пишутся шрифтом GOST Type A.
Источник — страница PDF: берётся область без чужой рамки и штампа (region, доли листа), лишнее закрашивается (excludes),
белые поля обрезаются, содержимое вписывается в поле без растяжения и не заходит на штамп.
Тексты с именами компаний внутри области удаляются (redaction только текста, графика остаётся).
Исходные файлы открываются только на чтение, ничего не сохраняется.

Запуск: python make_a3.py <specs.py> <папка вывода> [id ...]
"""
from __future__ import annotations

import importlib.util
import json
import os
import sys
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image, ImageChops, ImageDraw, ImageFont

SCHOOL = Path(r"C:/Claude/portfolio/site/public/projects/school/sheets/05.jpg")
FONT = r"C:/Claude/portfolio/site/public/fonts/GOST_A.ttf"
W, H = 3000, 2122
FIELD = (128, 48, 2952, 2078)            # поле для чертежа внутри рамки (с отступом)
STAMP_KEEP = (2010, 1948, 2990, 2110)     # штамп + запас: содержимое сюда не заходит
SS = 2                                    # рендер с запасом и уменьшение — сглаживание
COMPANY = ["DataVolt", "DATAVOLT", "Datavolt", "L&T", "Larsen", "Toubro", "Arkada", "ARKADA", "Аркада",
           "Archivista", "ARCHIVISTA", "Doksal", "DOKSAL", "Luxhouse", "LUXHOUSE", "Чимган", "ЧИМГАН", "Gold Step", "GOLD STEP"]

# клетки штампа (пиксели листа школы)
C_PROJECT = (2371, 1971, 2973, 2018)
C_TITLE = (2371, 2021, 2720, 2094)
C_STAGE = (2723, 2046, 2796, 2069)
C_SHEET = (2799, 2046, 2872, 2069)
C_SHEETS = (2875, 2046, 2973, 2069)
C_CHECKED = (2142, 2046, 2240, 2069)
C_FORMAT = (2690, 2098, 2995, 2119)


def template() -> Image.Image:
    src = Image.open(SCHOOL).convert("RGB")
    t = src.copy()
    d = ImageDraw.Draw(t)
    d.rectangle((102, 26, 2973, 2094), fill="white")
    t.paste(src.crop((2037, 1967, 2977, 2097)), (2037, 1967))
    for c in (C_PROJECT, C_TITLE, C_STAGE, C_SHEET, C_SHEETS, C_CHECKED, C_FORMAT):
        d.rectangle(c, fill="white")
    return t


def font(sz):
    return ImageFont.truetype(FONT, sz)


def fit_text(d, text, box, size, min_size=14, lines_max=2):
    """Текст по центру клетки; уменьшает кегль и переносит на 2 строки, если не влезает."""
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0 - 10, y1 - y0 - 4
    for sz in range(size, min_size - 1, -1):
        f = font(sz)
        words = text.split()
        lines, cur = [], ""
        for w in words:
            t = (cur + " " + w).strip()
            if d.textlength(t, font=f) <= bw:
                cur = t
            else:
                if cur:
                    lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        lh = sz * 1.15
        if len(lines) <= lines_max and all(d.textlength(l, font=f) <= bw for l in lines) and lh * len(lines) <= bh + 2:
            y = (y0 + y1) / 2 - lh * len(lines) / 2
            for l in lines:
                d.text(((x0 + x1) / 2, y + lh / 2), l, font=f, fill=(30, 30, 30), anchor="mm")
                y += lh
            return
    raise ValueError(f"не влезает: {text}")


def stamp(img, project, title, stage, num, total, fmt="А3"):
    d = ImageDraw.Draw(img)
    project = project.replace("—", "-").replace("–", "-")  # в GOST_A есть только дефис
    title = title.replace("—", "-").replace("–", "-")
    fit_text(d, project, C_PROJECT, 30, lines_max=1)
    fit_text(d, title, C_TITLE, 22, min_size=15, lines_max=3)
    fit_text(d, stage, C_STAGE, 21, lines_max=1)
    fit_text(d, f"{num:02d}", C_SHEET, 21, lines_max=1)
    fit_text(d, str(total), C_SHEETS, 21, lines_max=1)
    f = font(20)
    d.text((2724, 2108), f"Формат {fmt}", font=f, fill=(30, 30, 30), anchor="lm")


# ---------- источник ----------

def open_page(path, pno, redact=True, remove_art=(), strip=()):
    doc = pymupdf.open(path)  # только чтение: изменения в памяти, файл не сохраняется
    page = doc[pno]
    if strip:  # чужой штамп: снять линии и картинки целиком внутри рамки, текст рядом не трогать
        for fr in strip:
            page.add_redact_annot(frac_rect(page, fr), fill=False)
        page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
                              graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
                              text=pymupdf.PDF_REDACT_TEXT_NONE)
    if remove_art:  # вывески/логотипы на чертеже: контуры внутри рамки убрать, под рамку подложить цвет фона
        for fr in remove_art:
            box = frac_rect(page, fr)
            fills = {}
            for p in page.get_drawings():
                f = p.get("fill")
                if f and p["rect"].intersects(box):
                    k = tuple(round(c, 3) for c in f)
                    fills[k] = fills.get(k, 0) + 1
            bg = max(fills, key=fills.get) if fills else (1, 1, 1)
            page.add_redact_annot(box, fill=False)
            page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
                                  graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_COVERED,
                                  text=pymupdf.PDF_REDACT_TEXT_NONE)
            sh = page.new_shape()
            sh.draw_rect(box)
            sh.finish(fill=bg, color=None)
            sh.commit(overlay=False)
    if redact:
        n = 0
        for w in COMPANY:
            for r in page.search_for(w):
                page.add_redact_annot(r, fill=False)
                n += 1
        if n:
            page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE,
                                  graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                                  text=pymupdf.PDF_REDACT_TEXT_REMOVE)
    return doc, page


def frac_rect(page, fr):
    R = page.rect
    return pymupdf.Rect(R.x0 + fr[0] * R.width, R.y0 + fr[1] * R.height, R.x0 + fr[2] * R.width, R.y0 + fr[3] * R.height)


def render(page, clip, zoom):
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), clip=clip, alpha=False)
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def paint_excludes(img, region, excludes, page):
    """excludes — доли всего листа; region — Rect области в пунктах."""
    d = ImageDraw.Draw(img)
    sx = img.width / region.width
    sy = img.height / region.height
    for fr in excludes:
        r = frac_rect(page, fr)
        d.rectangle(((r.x0 - region.x0) * sx, (r.y0 - region.y0) * sy, (r.x1 - region.x0) * sx, (r.y1 - region.y0) * sy),
                    fill="white")


def _thin(frac, idx, gap=5, lo=0.3):
    """Полоса idx — тонкая линия: по обе стороны на gap пикселей почти пусто."""
    n = len(frac)
    left = frac[max(0, idx - gap)] if idx - gap >= 0 else 0
    right = frac[min(n - 1, idx + gap)] if idx + gap < n else 0
    return min(left, right) < lo


def content_bbox(img, line_frac=0.55, thr=238, min_count=2, pad=6):
    """Рамка содержимого: без тонких длинных линий (рамки листа) и редких точек; плотные виды не трогаем."""
    a = np.asarray(img.convert("L")) < thr
    rf, cf = a.mean(1), a.mean(0)
    a = a.copy()
    H_, W_ = a.shape
    eh, ew = max(2, int(H_ * 0.04)), max(2, int(W_ * 0.04))
    for y in range(H_):
        near = y < eh or y >= H_ - eh
        if (rf[y] > line_frac or (near and rf[y] > 0.15)) and _thin(rf, y):
            a[y, :] = False
    for x in range(W_):
        near = x < ew or x >= W_ - ew
        if (cf[x] > line_frac or (near and cf[x] > 0.15)) and _thin(cf, x):
            a[:, x] = False
    ys = np.where(a.sum(1) >= min_count)[0]
    xs = np.where(a.sum(0) >= min_count)[0]
    if not len(xs):
        return 0, 0, img.width, img.height
    return (max(0, xs[0] - pad), max(0, ys[0] - pad), min(img.width, xs[-1] + 1 + pad), min(img.height, ys[-1] + 1 + pad))


def place(mask: np.ndarray, field=FIELD, keep=STAMP_KEEP, align=None, _k=None, _single=False):
    """Масштаб и место: максимум без растяжения, содержимое не заходит на штамп. mask — непустые пиксели содержимого."""
    fw, fh = field[2] - field[0], field[3] - field[1]
    ch, cw = mask.shape
    s0 = min(fw / cw, fh / ch)
    small = Image.fromarray((mask * 255).astype(np.uint8))
    if align is None:  # сначала по центру поля, уменьшая не больше чем на ~10 %
        for k in range(0, 6):
            for al in ((0.5, 0.5), (0.5, 0.0)):
                try:
                    return place(mask, field, keep, align=al, _k=k, _single=True)
                except RuntimeError:
                    pass
    for k in ([_k] if _single else range(0, 40)):
        s = s0 * (0.97 ** k)
        w, h = round(cw * s), round(ch * s)
        cands = []
        for ax, ay in ((0.5, 0.5), (0.5, 0.0), (0.0, 0.5), (0.0, 0.0), (0.25, 0.0), (0.5, 0.25)) if align is None else (align,):
            x = field[0] + (fw - w) * ax
            y = field[1] + (fh - h) * ay
            cands.append((x, y))
        sm = np.asarray(small.resize((max(1, w // 4), max(1, h // 4)), Image.BOX)) > 8
        for x, y in cands:
            kx0 = int((keep[0] - x) / 4); ky0 = int((keep[1] - y) / 4)
            kx1 = int((keep[2] - x) / 4); ky1 = int((keep[3] - y) / 4)
            sub = sm[max(0, ky0):max(0, ky1), max(0, kx0):max(0, kx1)]
            if not sub.size or not sub.any():
                return s, round(x), round(y), w, h
    raise RuntimeError("не удалось разместить")


def darken(img, gamma):
    if gamma == 1:
        return img
    lut = [round(255 * ((i / 255) ** gamma)) for i in range(256)]
    return img.point(lut * 3)


def build_pdf_content(spec):
    """Содержимое листа из страницы PDF -> (PIL высокого разрешения, маска содержимого для размещения)."""
    doc, page = open_page(spec["src"], spec["page"], redact=spec.get("redact", True), remove_art=spec.get("remove_art", ()),
                          strip=spec.get("strip", ()))
    region = frac_rect(page, spec.get("region", (0, 0, 1, 1)))
    lo_zoom = 1600 / max(region.width, region.height)
    lo = render(page, region, lo_zoom)
    paint_excludes(lo, region, spec.get("excludes", []), page)
    bx0, by0, bx1, by1 = spec.get("bbox_px") or content_bbox(lo, spec.get("line_frac", 0.55))
    clip = pymupdf.Rect(region.x0 + bx0 / lo_zoom, region.y0 + by0 / lo_zoom, region.x0 + bx1 / lo_zoom, region.y0 + by1 / lo_zoom)
    mask = np.asarray(lo.crop((bx0, by0, bx1, by1)).convert("L")) < 238
    s, x, y, w, h = place(mask, align=spec.get("align"))
    # s — px листа на px низкого рендера; в пунктах: s * lo_zoom
    hi_zoom = s * lo_zoom * SS
    hi = render(page, clip, hi_zoom)
    paint_excludes(hi, clip, spec.get("excludes", []), page)
    hi = hi.resize((w, h), Image.LANCZOS)
    doc.close()
    return darken(hi, spec.get("gamma", 1.0)), x, y


def build_image_content(spec):
    """Встроенная картинка страницы PDF (самая большая)."""
    doc = pymupdf.open(spec["src"])
    page = doc[spec["page"]]
    best = max(page.get_images(full=True), key=lambda im: im[2] * im[3])
    pix = pymupdf.Pixmap(doc, best[0])
    if pix.n - pix.alpha >= 4:
        pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
    img = Image.frombytes("RGB" if pix.n == 3 else "L", (pix.width, pix.height), pix.samples).convert("RGB")
    doc.close()
    if spec.get("crop"):
        c = spec["crop"]
        img = img.crop((round(c[0] * img.width), round(c[1] * img.height), round(c[2] * img.width), round(c[3] * img.height)))
    bx = content_bbox(img, spec.get("line_frac", 0.55))
    img = img.crop(bx)
    mask = np.asarray(img.convert("L")) < 238
    s, x, y, w, h = place(mask, align=spec.get("align"))
    return img.resize((w, h), Image.LANCZOS), x, y


def build_stack(spec):
    """Несколько страниц (полос) одним листом: rows × cols, по порядку."""
    parts = []
    for pno in spec["pages"]:
        doc, page = open_page(spec["src"], pno)
        z = spec.get("zoom", 6)
        img = render(page, page.rect, z)
        img = img.crop(content_bbox(img))
        parts.append(img)
        doc.close()
    cols = spec.get("cols", 1)
    gap = spec.get("gap", 40)
    rows = (len(parts) + cols - 1) // cols
    cw = max(p.width for p in parts)
    rh = [max(p.height for p in parts[r * cols:(r + 1) * cols]) for r in range(rows)]
    sheet = Image.new("RGB", (cw * cols + gap * (cols - 1), sum(rh) + gap * (rows - 1)), "white")
    y = 0
    for r in range(rows):
        for c in range(cols):
            i = r * cols + c
            if i < len(parts):
                sheet.paste(parts[i], (c * (cw + gap), y))
        y += rh[r] + gap
    mask = np.asarray(sheet.convert("L").resize((max(1, sheet.width // 4), max(1, sheet.height // 4)))) < 238
    mask_full = np.asarray(sheet.convert("L")) < 238
    s, x, y, w, h = place(mask_full, align=spec.get("align"))
    return sheet.resize((w, h), Image.LANCZOS), x, y


def make(spec, project, stage, num, total, tmpl):
    kind = spec.get("kind", "pdf")
    if kind == "pdf":
        content, x, y = build_pdf_content(spec)
    elif kind == "image":
        content, x, y = build_image_content(spec)
    else:
        content, x, y = build_stack(spec)
    img = tmpl.copy()
    under = img.crop((x, y, x + content.width, y + content.height))
    img.paste(ImageChops.darker(under, content), (x, y))
    for r in spec.get("clone", []):  # мелкие вывески на видах: копия соседнего куска того же фасада (x0,y0,x1,y1,dy)
        x0, y0, x1, y1, dy = r
        img.paste(img.crop((x0, y0 + dy, x1, y1 + dy)), (x0, y0))
    for r in spec.get("patch", []):  # заливка средним цветом рамки вокруг
        a = np.asarray(img).astype(int)
        x0, y0, x1, y1 = r
        ring = np.concatenate([a[y0 - 3:y0, x0:x1].reshape(-1, 3), a[y1:y1 + 3, x0:x1].reshape(-1, 3),
                               a[y0:y1, x0 - 3:x0].reshape(-1, 3), a[y0:y1, x1:x1 + 3].reshape(-1, 3)])
        ImageDraw.Draw(img).rectangle(r, fill=tuple(int(v) for v in np.median(ring, 0)))
    stamp(img, project, spec["title"], stage, num, total)
    return img


if __name__ == "__main__":
    sp = importlib.util.spec_from_file_location("specs", sys.argv[1])
    S = importlib.util.module_from_spec(sp)
    sp.loader.exec_module(S)
    out = Path(sys.argv[2])
    only = set(sys.argv[3:])
    tmpl = template()
    for proj in S.PROJECTS:
        od = out / proj["slug"]
        od.mkdir(parents=True, exist_ok=True)
        total = len(proj["sheets"])
        meta = []
        for i, spec in enumerate(proj["sheets"], 1):
            fn = f"{i:02d}.jpg"
            meta.append({"number": i, "title": spec["title"], "src": f"/projects/{proj['slug']}/sheets/{fn}",
                         "width": W, "height": H})
            if only and spec["id"] not in only:
                continue
            if os.environ.get("SLUG") and proj["slug"] != os.environ["SLUG"]:  # SLUG=nukus — только один проект
                continue
            img = make(spec, proj["project"], proj["stage"], i, total, tmpl)
            img.save(od / fn, quality=85)
            print(proj["slug"], fn, spec["id"], "—", spec["title"])
        if not only and (not os.environ.get("SLUG") or proj["slug"] == os.environ["SLUG"]):
            json.dump(meta, open(out / f"sheets-{proj['slug']}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
