"""Картинки для планшета Nurafshon из PDF рабочих чертежей: 3D-виды Revit (листы 10.1–10.3) и план мебели (6.1).

Каждый вид — самое большое связное пятно рисунка в своей половине листа (подписи отдельно и отпадают).
Перекраска в две краски проекта:
  *-light.png — для светлой плашки: тёмная краска, прозрачность = темнота пикселя (белое — прозрачно);
  *-ink.png   — для тёмного фона: светлая краска, прозрачность = темнота пикселя.
Запуск: python board_views.py <PDF> <папка вывода>
"""
import sys
from pathlib import Path

import cv2
import numpy as np
import pymupdf

DARK = (46, 31, 30)      # #2e1f1e — тёмная краска планшетов Nukus
INK = (189, 159, 131)    # #bd9f83 — светлая
ZOOM = 5
VIEWS = {  # имя: (страница PDF, половина)
    "axo-cut": (26, 0), "axo-nw": (26, 1), "studio": (27, 0), "bedroom": (27, 1), "kids": (28, 0), "bath": (28, 1),
}
PLAN_CLIP = (78, 60, 516, 752)   # лист 6.1 — план с мебелью, pt


def render(page, clip):
    pix = page.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), clip=pymupdf.Rect(*clip), alpha=False)
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3)


def blob_crop(img, pad=12):
    g = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    m = (g < 235).astype(np.uint8) * 255
    m2 = cv2.dilate(m, np.ones((15, 15), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m2)
    i = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    x, y, w, h = st[i, :4]
    return img[max(y - pad, 0): y + h + pad, max(x - pad, 0): x + w + pad]


def tint(img, color, gain=1.0):
    g = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    a = np.clip((1 - g) * gain, 0, 1)
    out = np.zeros((*g.shape, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = color[2], color[1], color[0]
    out[..., 3] = (a * 255).astype(np.uint8)
    return out


def save(path, arr):
    cv2.imencode(".png", arr)[1].tofile(str(path))  # cv2.imwrite не пишет пути с кириллицей


def main():
    doc = pymupdf.open(sys.argv[1])
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for name, (pn, half) in VIEWS.items():
        p = doc[pn - 1]
        w, h = p.rect.width, p.rect.height
        clip = (20 + half * (w / 2 - 20), 20, w / 2 + half * (w / 2 - 20), h - 150)
        img = blob_crop(render(p, clip))
        save(out / f"{name}-light.png", tint(img, DARK, 1.15))
        save(out / f"{name}-ink.png", tint(img, INK, 1.15))
        print(name, img.shape[1], "×", img.shape[0])
    img = render(doc[9 - 1], PLAN_CLIP)
    save(out / "plan-light.png", tint(img, DARK, 1.3))
    save(out / "plan-ink.png", tint(img, INK, 1.3))
    print("plan", img.shape[1], "×", img.shape[0])


if __name__ == "__main__":
    main()
