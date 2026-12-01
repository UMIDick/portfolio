"""Доска «Решения (★)»: номер, что выбрано и другие варианты. Запуск: python decisions_board.py <out.jpg>"""
import sys

sys.stdout.reconfigure(encoding="utf-8")
from album_3d import BG, FG, MUTED, ACC, font
from PIL import Image, ImageDraw, ImageFont

STAR = ImageFont.truetype("C:/Windows/Fonts/seguisym.ttf", 40)  # в Segoe UI нет ★


def text(d, xy, s, f, fill):
    """Текст; «★» рисуется шрифтом Segoe UI Symbol."""
    x, y = xy
    for i, part in enumerate(s.split("★")):
        if i:
            sf = ImageFont.truetype("C:/Windows/Fonts/seguisym.ttf", f.size)
            d.text((x, y), "★", font=sf, fill=(230, 190, 90))
            x += d.textlength("★", font=sf)
        d.text((x, y), part, font=f, fill=fill)
        x += d.textlength(part, font=f)

HEAD = "Решения приняты по ★"
SUB = "Хотите другой вариант — напишите номер и букву, например «2б», — переделаю эту часть."
ITEMS = [
    ("1", "Новые листы Nukus в ленте", "★ а) после 3D-видов: 06–10, остальные сдвинуты", "б) в начало 01–05 · в) в конец 26–30"),
    ("2", "Лист «Разрезы» (А1, 25 этажей)", "★ а) целиком на один А3, текст мелкий", "б) два листа: эт. 4–14 и 15–кровля · в) не брать"),
    ("3", "Кассеты Datacentr", "★ а) лицо + контур швов, без перфорации (ответ 4а)", "б) перфорированные — чуть темнее"),
    ("4", "Двери", "★ а) простые коробки", "б) настоящая форма (+100 тыс. треуг.) · в) без дверей"),
    ("5", "Цвета кассет", "★ а) W светлые, G тёмно-серые — как в Revit", "б) G светлее · в) один цвет"),
    ("6", "Под зданием на карточке", "★ а) план 1-го этажа, как у школы и башни", "б) 3-й этаж, как на значке"),
    ("7", "Кровля", "★ а) как в АР и КЖ, без стальных рам", "б) добавить стальные рамы (+20 тыс. треуг.)"),
    ("8", "Общая команда npm run models", "★ а) Datacentr не добавлен до подключения", "б) добавить сейчас"),
]


def main(out):
    W, pad, row = 2400, 80, 128
    H = 260 + row * len(ITEMS) + 40
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    text(d, (pad, 56), HEAD, font(60, True), FG)
    d.text((pad, 144), SUB, font=font(34), fill=MUTED)
    y = 250
    for num, what, chosen, other in ITEMS:
        d.text((pad, y), num, font=font(56, True), fill=ACC)
        d.text((pad + 90, y + 4), what, font=font(34, True), fill=FG)
        text(d, (pad + 820, y + 4), chosen, font(34), FG)
        d.text((pad + 820, y + 52), other, font=font(30), fill=MUTED)
        d.line((pad, y + row - 14, W - pad, y + row - 14), fill=(50, 50, 58), width=2)
        y += row
    im.save(out, quality=90)
    print(out, W, H)


if __name__ == "__main__":
    main(sys.argv[1])
