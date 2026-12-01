"""Кадры страниц-кейсов (Datacentr, Nukus towers) для сайта.

Читает content/cases/<slug>.json, находит все картинки с полем "frame" (номер кадра из
portfolio/projects/<Проект>/_portfolio/кадры, имя файла начинается с номера) и пишет
public/projects/<slug>/frames/<frame>.jpg: длинная сторона ≤ MAX_SIDE (у героя — "max"),
JPG q 85, не больше MAX_BYTES (иначе ниже качество, затем меньше размер).
Обратно в JSON пишет src / width / height. Необязательно: "crop": [x0, y0, x1, y1] — доли кадра.
Чужие названия (правило: без логотипов и имён поставщиков/заказчиков на картинках), доли кадра после crop:
"blur": [[x0, y0, x1, y1, k], …] — медианный фильтр k px готового кадра (мелкие буквы, например
название поставщика на защитной плёнке, пропадают, формы остаются); "redact": [[x0, y0, x1, y1], …] —
закрасить белым (строка подписи). У таких кадров к имени файла добавляется «r».
Пара «до / после» ({"before": …, "after": …}) приводится к одному размеру — по «после».

Запуск: npm run frames   (нужен Pillow; исходники в git не идут)
"""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

Image.MAX_IMAGE_PIXELS = None

SITE = Path(__file__).resolve().parent.parent
PROJECTS = SITE.parent / "projects"
SOURCES = {
    "datacentr": PROJECTS / "Datacentr" / "_portfolio" / "кадры",
    "nukus": PROJECTS / "Nukus towers" / "_portfolio" / "кадры",
}
MAX_SIDE = 3000
MAX_BYTES = 800 * 1024
QUALITY = 85


def source(slug: str, frame: str) -> Path:
    found = sorted(p for p in SOURCES[slug].glob(f"{frame} *") if p.suffix.lower() in (".png", ".jpg", ".jpeg"))
    if not found:
        sys.exit(f"{slug}: нет кадра {frame} в {SOURCES[slug]}")
    return found[0]


def load(slug: str, img: dict) -> Image.Image:
    im = Image.open(source(slug, img["frame"]))
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.split()[-1])
        im = bg
    else:
        im = im.convert("RGB")
    if "crop" in img:
        x0, y0, x1, y1 = img["crop"]
        w, h = im.size
        im = im.crop((round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h)))
    return clean(img, im)


def clean(img: dict, im: Image.Image) -> Image.Image:
    """"blur" и "redact" — в пикселях готового кадра, поэтому сначала уменьшаем до его размера."""
    if "blur" not in img and "redact" not in img:
        return im
    side = img.get("max", MAX_SIDE)
    if max(im.size) > side:
        im = im.copy()
        im.thumbnail((side, side), Image.LANCZOS)
    w, h = im.size
    for x0, y0, x1, y1, k in img.get("blur", []):
        box = (round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h))
        pad = (max(0, box[0] - k), max(0, box[1] - k), min(w, box[2] + k), min(h, box[3] + k))
        part = im.crop(pad).filter(ImageFilter.MedianFilter(k))  # с запасом k — без шва по краю области
        im.paste(part.crop((box[0] - pad[0], box[1] - pad[1], box[2] - pad[0], box[3] - pad[1])), box[:2])
    draw = ImageDraw.Draw(im)
    for x0, y0, x1, y1 in img.get("redact", []):
        draw.rectangle((round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h)), fill="white")
    return im


def encode(im: Image.Image, max_side: int) -> tuple[bytes, tuple[int, int]]:
    side = max_side
    while True:
        cur = im.copy()
        if max(cur.size) > side:
            cur.thumbnail((side, side), Image.LANCZOS)
        for q in (QUALITY, 80, 75):
            buf = io.BytesIO()
            cur.save(buf, "JPEG", quality=q, optimize=True, progressive=True)
            if buf.tell() <= MAX_BYTES:
                return buf.getvalue(), cur.size
        side = int(max(cur.size) * 0.88)


def write(slug: str, img: dict, im: Image.Image, max_side: int, name: str) -> None:
    data, (w, h) = encode(im, max_side)
    out = SITE / "public" / "projects" / slug / "frames" / f"{name}.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    img["src"] = f"/projects/{slug}/frames/{name}.jpg"
    img["width"], img["height"] = w, h
    print(f"  {name}.jpg  {w}x{h}  {len(data) // 1024} KB")


def name_of(img: dict) -> str:
    return img["frame"] + ("c" if "crop" in img else "") + ("r" if "blur" in img or "redact" in img else "")


def walk(node, slug: str) -> None:
    if isinstance(node, dict):
        if "before" in node and "after" in node:
            after, before = node["after"], node["before"]
            a = load(slug, after)
            write(slug, after, a, MAX_SIDE, name_of(after))
            b = load(slug, before).resize((after["width"], after["height"]), Image.LANCZOS)
            write(slug, before, b, max(after["width"], after["height"]), name_of(before))
            return
        if "frame" in node:
            write(slug, node, load(slug, node), node.get("max", MAX_SIDE), name_of(node))
            return
        for v in node.values():
            walk(v, slug)
    elif isinstance(node, list):
        for v in node:
            walk(v, slug)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    slugs = sys.argv[1:] or list(SOURCES)
    for slug in slugs:
        path = SITE / "content" / "cases" / f"{slug}.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        print(slug)
        walk(data, slug)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
