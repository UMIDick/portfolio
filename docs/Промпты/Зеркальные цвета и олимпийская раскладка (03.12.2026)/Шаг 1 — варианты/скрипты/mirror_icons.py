"""Зеркальные значки Datacentr и Nukus: те же две краски, но наоборот.

Значки нарисованы ровно двумя красками (фон bg и линия ink, края сглажены смесью этих двух),
поэтому зеркало — попиксельно new = bg + ink - old: фон становится линией, линия фоном,
полутона на краях переходят в зеркальные полутона. Прозрачность (углы) не меняется.

  mirror(dark)  -> вся карточка в цвете, линии и надпись тёмные          (<slug>-full.png)
  mirror(light) -> цветная шапка с тёмной надписью, тело тёмное, линии цветные (<slug>-head.png)

Запуск: python mirror_icons.py <папка site/public/icons> <папка вывода>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

NAME = {"dark": "full", "light": "head"}  # по виду: full — вся карточка в цвете, head — цветная шапка
# Краски значков (как в make_icons.py / icon_label.py): (тёмная bg, цветная ink)
COLORS = {"datacentr": ((26, 42, 58), (139, 161, 198)), "nukus": ((58, 46, 48), (194, 161, 130))}


def mirror(src: Path, dst: Path, bg, ink):
    a = np.array(Image.open(src).convert("RGBA")).astype(np.int16)
    s = np.array(bg, np.int16) + np.array(ink, np.int16)
    a[:, :, :3] = np.clip(s - a[:, :, :3], 0, 255)
    Image.fromarray(a.astype(np.uint8), "RGBA").save(dst, optimize=True)


def main():
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for slug, (bg, ink) in COLORS.items():
        for side in ("dark", "light"):
            dst = out / f"{slug}-{NAME[side]}.png"
            mirror(src / f"{slug}-{side}.png", dst, bg, ink)
            print(dst.name, dst.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
