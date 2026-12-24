"""Рендеры Nurafshon для карусели на втором экране проекта: исходные JPG 3ds Max без пересжатия.

Берёт папку проекта (только читает), кладёт public/projects/nurafshon/renders/NN.jpg и content/renders/nurafshon.json.
Не берём: 5 видов спальни с чужой вывеской «COLLECT Interior Design» на стене и повтор (1_View12 = 1_View11).
Запуск: python scripts/make-renders.py
"""
import json
import shutil
from pathlib import Path

from PIL import Image

SITE = Path(__file__).resolve().parent.parent
SRC = Path(r"C:\Claude\work\projects\Интерьер 06.12.2026\files")
OUT = SITE / "public/projects/nurafshon/renders"
ROOMS = [
    ("Студия", ["1_View250000", "1_View240000", "1_View040000", "1_View05", "1_View06", "1_View07", "1_View08",
                "1_View210000", "1_View23", "1_View18", "1_View17", "1_View030000"]),
    ("Спальня", ["1_View070000", "1_View03", "1_View06 (1)", "1_View09 (1)"]),
    ("Детская", ["1_View04 (2)", "1_View02 (2)", "1_View01 (2)", "1_View03 (2)"]),
    ("Санузел", ["1_View01 (1)", "1_View03 (1)", "1_View07 (1)", "1_View04 (1)", "1_View05 (2)", "1_View06 (2)",
                 "1_View02 (1)", "1_View08 (1)", "1_View09 (2)"]),
    ("Прихожая и коридор", ["1_View200000", "1_View220000", "1_View09", "1_View10", "1_View13", "1_View12", "1_View15",
                            "11", "1_View14", "1_View16", "1_View190000"]),
]
# первым — вид студии на кухню
ROOMS[0][1].insert(0, ROOMS[0][1].pop())

shutil.rmtree(OUT, ignore_errors=True)
OUT.mkdir(parents=True)
items = []
for room, names in ROOMS:
    for name in names:
        n = len(items) + 1
        dst = OUT / f"{n:02d}.jpg"
        shutil.copyfile(SRC / f"{name}.jpg", dst)
        w, h = Image.open(dst).size
        items.append({"number": n, "title": room, "src": f"/projects/nurafshon/renders/{dst.name}", "width": w, "height": h})
(SITE / "content/renders").mkdir(exist_ok=True)
(SITE / "content/renders/nurafshon.json").write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(len(items), "рендеров,", round(sum(p.stat().st_size for p in OUT.iterdir()) / 1e6), "МБ")
