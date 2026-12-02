"""Доска «Решения (★)» по 3D-макету Nukus. Запуск: python decisions_nukus.py <out.jpg>
Оформление — как у decisions_board.py (Datacentr) из ../../скрипты."""
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "скрипты"))
from album_3d import BG, FG, MUTED, ACC, font  # noqa: E402
from decisions_board import text  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

HEAD = "Nukus 3D — решения приняты по ★"
SUB = "Хотите другой вариант — напишите номер и букву, например «2б», — переделаю эту часть."
ITEMS = [
    ("1", "Отгибы кассет (полосы 30–70 мм)", "★ а) лицо + отгибы: 305 тыс. треуг., GLB 1,6 МБ", "б) только лицо: 245 тыс., 1,2 МБ — вблизи столбы чуть площе"),
    ("2", "Цвет чёрных кассет и отливов", "★ а) тёмно-коричневый, в тон карточки", "б) серый, как у Datacentr"),
    ("3", "Окна (420 шт.)", "★ а) рама брусками вокруг стёкол, пена убрана", "б) настоящий профиль ПВХ: +120 тыс. треуг., +0,5 МБ"),
    ("4", "Под зданием и «печать»", "★ а) план типового этажа, как на значке", "б) 1-й этаж — в модели там только контур стилобата"),
    ("5", "Стилобат 1–3 эт. (условные стены)", "★ а) как в модели — глухой объём", "б) тёмное остекление по периметру (в модели его нет)"),
    ("6", "Общая команда npm run models", "★ а) Nukus не добавлен до подключения", "б) добавить сейчас"),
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
