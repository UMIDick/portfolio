"""Доска «Решения (★)» подключения Datacentr и Nukus. Запуск: python decisions_board.py <out.jpg>"""
import sys

from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding="utf-8")
BG, FG, MUTED, ACC = (24, 24, 30), (235, 235, 240), (150, 150, 165), (125, 149, 191)


def font(size, bold=False):
    return ImageFont.truetype(f"C:/Windows/Fonts/{'segoeuib' if bold else 'segoeui'}.ttf", size)


def text(d, xy, s, f, fill):
    """Текст; «★» — шрифтом Segoe UI Symbol (в Segoe UI его нет)."""
    x, y = xy
    for i, part in enumerate(s.split("★")):
        if i:
            sf = ImageFont.truetype("C:/Windows/Fonts/seguisym.ttf", f.size)
            d.text((x, y), "★", font=sf, fill=(230, 190, 90))
            x += d.textlength("★", font=sf)
        d.text((x, y), part, font=f, fill=fill)
        x += d.textlength(part, font=f)


HEAD = "Подключение Datacentr и Nukus — решения приняты по ★"
SUB = "Хотите другой вариант — напишите номер и букву, например «2б», — переделаю эту часть."
ITEMS = [
    ("1", "Номера листов внизу значков", "★ а) 1-24 и 1-30 — как в штампах листов и на странице",
     "б) сквозная нумерация, как у школы 26-40 и башни 41-50: Datacentr 51-74, Nukus 75-104"),
    ("2", "Пять карточек на главной", "★ а) один ряд чуть шире текста (до 1400 px), карточки ~258 px",
     "б) в колонке текста — карточки ~200 px · в) два ряда 3+2 — крупнее, но выше окна ноутбука"),
    ("3", "Порядок появления карточек", "★ а) от краёв к центру, центральная (Nukus) последней, 5,5 с",
     "б) слева направо по очереди"),
    ("4", "Название и вид объекта", "★ а) «Центр обработки данных» · «Навесной фасад из кассет АКП»;",
     "«Жилой комплекс Nukus» · «Навесной фасад жилой башни» (как на значках) · б) Datacentr / Nukus Towers"),
    ("5", "Планшет (экран 2)", "★ а) собран из 3D-макета по образцу школы: фасады, аксонометрия, «состав фасада»",
     "б) без планшета, только соседние проекты · в) доски этапа 3 (там цифры — против «как у школы»)"),
    ("6", "Фасады на планшете", "★ а) Datacentr — A и D, Nukus — южный и восточный (видны на аксонометрии)",
     "б) противоположные, как у школы: A и C, южный и северный"),
    ("7", "Высокие здания на странице", "★ а) камера отъезжает, пока крыша не войдёт в окно (ваш ответ «а»)",
     "б) смотреть выше / сверху — карточка крупнее, наклон другой"),
]


def main(out):
    W, pad, row = 2400, 80, 132
    H = 260 + row * len(ITEMS) + 40
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    text(d, (pad, 56), HEAD, font(58, True), FG)
    d.text((pad, 144), SUB, font=font(34), fill=MUTED)
    y = 250
    for num, what, chosen, other in ITEMS:
        d.text((pad, y), num, font=font(56, True), fill=ACC)
        d.text((pad + 90, y + 6), what, font=font(34, True), fill=FG)
        text(d, (pad + 720, y + 4), chosen, font(33), FG)
        d.text((pad + 720, y + 54), other, font=font(29), fill=MUTED)
        d.line((pad, y + row - 14, W - pad, y + row - 14), fill=(50, 50, 58), width=2)
        y += row
    im.save(out, quality=90)
    print(out, im.size)


if __name__ == "__main__":
    main(sys.argv[1])
