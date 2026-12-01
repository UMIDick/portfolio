"""Доски кейсов (Illustrator, этап 3 шаг 6) — на сайт.

Берёт из portfolio/projects/<Проект>/_portfolio/доски/:
  «NN название.jpg» (3000 × 2121) → public/projects/<slug>/sheets/NN.jpg + content/sheets/<slug>.json
  cover.jpg, plate.png               → public/projects/<slug>/
  icon-dark.png, icon-light.png      → public/icons/<slug>-dark.png, <slug>-light.png
Подпись доски — имя файла без номера. Галерея на странице-кейсе — тот же SheetGallery, что у листов.

  python scripts/make-boards.py [datacentr|nukus …]      (npm run boards)

Доски пересобираются в Illustrator: python portfolio/research/boards/make_boards.py dc|nk — потом снова этот скрипт.
.ai и папку _кадры в git не класть.
"""
import json
import re
import shutil
import sys
from pathlib import Path

from PIL import Image

SITE = Path(__file__).resolve().parents[1]
PROJECTS = SITE.parent / "projects"
PUBLIC = SITE / "public"

BOARDS = {
    "datacentr": PROJECTS / "Datacentr" / "_portfolio" / "доски",
    "nukus": PROJECTS / "Nukus towers" / "_portfolio" / "доски",
}


def run(slug: str, src: Path):
    if not src.is_dir():
        sys.exit(f"Нет папки досок: {src}")
    out = PUBLIC / "projects" / slug
    sheets_dir = out / "sheets"
    sheets_dir.mkdir(parents=True, exist_ok=True)
    for old in sheets_dir.glob("*.jpg"):
        old.unlink()

    sheets = []
    for f in sorted(src.glob("*.jpg")):
        m = re.match(r"^(\d{2}) (.+)\.jpg$", f.name)
        if not m:
            continue
        n = int(m.group(1))
        dst = sheets_dir / f"{n:02d}.jpg"
        shutil.copyfile(f, dst)
        with Image.open(dst) as im:
            w, h = im.size
        sheets.append({"number": n, "title": m.group(2), "src": f"/projects/{slug}/sheets/{n:02d}.jpg",
                       "width": w, "height": h})

    for name in ("cover.jpg", "plate.png"):
        shutil.copyfile(src / name, out / name)
    for tone in ("dark", "light"):
        shutil.copyfile(src / f"icon-{tone}.png", PUBLIC / "icons" / f"{slug}-{tone}.png")

    (SITE / "content" / "sheets" / f"{slug}.json").write_text(
        json.dumps(sheets, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with Image.open(out / "cover.jpg") as im:
        cw, ch = im.size
    kb = sum(p.stat().st_size for p in sheets_dir.glob("*.jpg")) // 1024
    print(f"{slug}: {len(sheets)} досок ({kb} КБ), cover {cw}x{ch}, plate, иконки")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    for slug in sys.argv[1:] or list(BOARDS):
        run(slug, BOARDS[slug])
