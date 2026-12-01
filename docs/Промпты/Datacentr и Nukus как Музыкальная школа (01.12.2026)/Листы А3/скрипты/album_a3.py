"""Альбом листов А3: контакт-листы по 6–8 листов в порядке ленты + обзор листов Central 05.11, не вошедших в ленту."""
import json, sys
from pathlib import Path
import pymupdf
import boards as B

T = Path(sys.argv[1]); SP = Path(sys.argv[2])
out = T / "Альбом"; out.mkdir(exist_ok=True)
plan = {"datacentr": ("Datacentr", [8, 8, 8]), "nukus": ("Nukus", [8, 8, 7, 7])}
k = 1
for slug, (name, chunks) in plan.items():
    meta = json.load(open(T / f"sheets-{slug}.json", encoding="utf-8"))
    total = len(meta); i = 0
    for part, n in enumerate(chunks, 1):
        items = meta[i:i + n]
        sheets = [[str(T / slug / f"{m['number']:02d}.jpg"), f"{m['number']:02d}", m["title"]] for m in items]
        head = f"{name} — листы А3 для ленты: {items[0]['number']}–{items[-1]['number']} из {total}"
        sub = "Свой штамп как у школы, чужих имён и логотипов нет. 3000 × 2122, в порядке ленты."
        B.sheet_board(slug, head, sub, sheets, out / f"{k:02d} {name} листы {items[0]['number']:02d}-{items[-1]['number']:02d}.jpg",
                      cols=4 if n > 6 else 3)
        i += n; k += 1
# обзор листов Central 05.11, которых нет в ленте
pdf = SP / "revit/all/Nukus central 05.11 все листы.pdf"
if not pdf.exists():  # задача 3: обзор Central уже не нужен — планы 2–5 и разрезы 6 вошли в ленту
    print("ok", k - 1); sys.exit()
names = ["00", "0", "1 Общие данные", "2 Планы, оси A-J", "3 Планы, оси 1-4", "4 Планы, оси J-A", "5 Планы, оси 4-1", "6 Разрезы",
         "7 Схема утепления, оси A-J", "8 Подсистема, оси A-J", "9 Облицовка, оси A-J", "10 Схема утепления, оси J-A",
         "11 Подсистема, оси J-A", "12 Облицовка, оси J-A", "13 Схема утепления, оси 1-4", "14 Подсистема, оси 1-4",
         "15 Облицовка, оси 1-4", "16 Схема утепления, оси 4-1", "17 Подсистема, оси 4-1", "18 Облицовка, оси 4-1",
         "19 Схема монтажа утеплителя", "20 Узлы", "21 Узлы"]
doc = pymupdf.open(pdf)
th = SP / "revit/thumbs"; th.mkdir(exist_ok=True)
sheets = []
for pno in list(range(2, 23)) + [28]:
    p = doc[pno]; z = 700 / max(p.rect.width, p.rect.height)
    f = th / f"{pno:02d}.png"; p.get_pixmap(matrix=pymupdf.Matrix(z, z)).save(str(f))
    nm = names[pno] if pno < 23 else "38 Ведомость"
    num, title = nm.split(" ", 1)
    sheets.append([str(f), num, title])
B.sheet_board("nukus", "Nukus — ещё 22 листа в модели Central 05.11 (в ленту не входили)",
              "Листов 7.1–7.3 и 10.1 нет ни в одной модели. Близкие по смыслу — 2–5 «Планы» и 6 «Разрезы». Штамп на них ещё чужой.",
              sheets, out / f"{k:02d} Nukus — что ещё есть в модели.jpg", cols=6)
print("ok", k)
