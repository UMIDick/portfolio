"""Планшет-обложка Nurafshon (2560 × 1811) в стиле обложек сайта (квартира, школа, Datacentr, Nukus):
шапка с трапецией, сверху — «Перспектива» и «Планировка» на светлых плашках и помещения плашками между ними,
снизу — четыре помещения в 3D светлой краской на тёмном, пунктирные стрелки от плашек к помещениям.

Картинки — board_views.py (3D-виды Revit с листов 10.1–10.3 и план 6.1 из PDF XONADON).
Запуск: python make_board.py <папка картинок> <out.html> [color]
  color — вариант Б: внизу цветные рендеры 3ds Max (files\\*.jpg) вместо 3D-видов в краске проекта.
Снимок: node board-shots.mjs jobs.json (из «Datacentr и Nukus…/Подключение/скрипты»), затем JPG.
"""
import sys
from pathlib import Path

from PIL import Image

FONT = "file:///C:/Claude/portfolio/site/public/fonts/GOST_A.ttf"
W, H, HDR = 2560, 1811, 84
C = dict(body="#3c2827", light="#bd9f83", hdrl="#634743", plate="#c7ab91", dark="#2e1f1e")
TITLE, SUBTITLE = "КВАРТИРА NURAFSHON", "ИНТЕРЬЕР КВАРТИРЫ · XONADON, 2026"
ROOMS = [("studio", "Студия", "39,7"), ("bedroom", "Спальня", "11,4"), ("kids", "Детская", "11,7"), ("bath", "Санузел", "4,6")]
RENDERS = Path(r"C:/Claude/work/projects/Интерьер 06.12.2026/files")
# Вариант Б: рендеры 3ds Max по помещениям (подобраны по виду)
COLOR = {"studio": "1_View030000.jpg", "bedroom": "1_View070000.jpg", "kids": "1_View04 (2).jpg", "bath": "1_View09 (2).jpg"}
M2 = 'м<sup>2</sup>'  # «²» в GOST_A похож на «l»


def size(p):
    return Image.open(p).size


def fit(p, bw, bh):
    w, h = size(p)
    s = min(bw / w, bh / h)
    return w * s, h * s


def arrow(x0, y0, x1, y1, low):
    """Пунктир: сначала вниз из плашки, ниже плашек — в сторону, к помещению."""
    c1, c2 = (x0, low), (x1, low)
    return (f'<path d="M{x0:.0f},{y0:.0f} C{c1[0]:.0f},{c1[1]:.0f} {c2[0]:.0f},{c2[1]:.0f} {x1:.0f},{y1:.0f}" fill="none" '
            f'stroke="{C["light"]}" stroke-width="6.5" stroke-dasharray="26 17" stroke-linecap="round" marker-end="url(#chev)"/>')


def build(src: Path, color: bool):
    parts, svg = [], []
    top, bot = 150, 840
    M, G = 60, 60
    # левая плашка — перспектива с разрезом
    axo = src / "axo-cut-light.png"
    aw, ah = fit(axo, 700, bot - top - 150)
    lw = aw + 110
    parts.append(f'<div class="plate" style="left:{M}px;top:{top}px;width:{lw:.0f}px;height:{bot - top}px">'
                 f'<img src="{axo.as_uri()}" style="left:{(lw - aw) / 2:.0f}px;top:40px;width:{aw:.0f}px">'
                 f'<div class="plbl">ПЕРСПЕКТИВА</div></div>')
    # правая плашка — планировка
    plan = src / "plan-light.png"
    pw_, ph_ = fit(plan, 600, bot - top - 150)
    rw = pw_ + 160
    rx = W - M - rw
    parts.append(f'<div class="plate" style="left:{rx:.0f}px;top:{top}px;width:{rw:.0f}px;height:{bot - top}px">'
                 f'<img src="{plan.as_uri()}" style="left:{(rw - pw_) / 2:.0f}px;top:40px;width:{pw_:.0f}px">'
                 f'<div class="plbl">ПЛАНИРОВКА</div></div>')
    # центр — помещения плашками в ряд (порядок как у картинок внизу — стрелки не пересекаются)
    cx0, cx1 = M + lw + G, rx - G
    parts.append(f'<div class="box" style="left:{cx0:.0f}px;top:{top}px;width:{cx1 - cx0:.0f}px;height:{bot - top}px"></div>')
    parts.append(f'<div class="cap" style="left:{cx0:.0f}px;width:{cx1 - cx0:.0f}px;top:{top + 80}px">КВАРТИРА 67 {M2}</div>')
    gx = 30
    pw, ph = (cx1 - cx0 - 2 * 50 - 3 * gx) / 4, 170
    y = top + 230
    pills = []
    for i, (_, name, area) in enumerate(ROOMS):
        x = cx0 + 50 + i * (pw + gx)
        parts.append(f'<div class="call" style="left:{x:.0f}px;top:{y:.0f}px;width:{pw:.0f}px;height:{ph}px">'
                     f'<span>{name}<br>{area} {M2}</span></div>')
        pills.append((x + pw / 2, y + ph))
    # низ — четыре помещения
    y0, y1 = bot + 170, H - 120
    cw = (W - 2 * M - 3 * G) / 4
    for i, (slug, name, area) in enumerate(ROOMS):
        x = M + i * (cw + G)
        if color:
            p = RENDERS / COLOR[slug]
            parts.append(f'<div class="photo" style="left:{x:.0f}px;top:{y0}px;width:{cw:.0f}px;height:{y1 - y0}px;'
                         f'background:url(\'{p.as_uri()}\') center/cover"></div>')
        else:
            p = src / f"{slug}-ink.png"
            iw, ih = fit(p, cw, y1 - y0)
            parts.append(f'<img src="{p.as_uri()}" style="left:{x + (cw - iw) / 2:.0f}px;top:{y0 + (y1 - y0 - ih) / 2:.0f}px;width:{iw:.0f}px">')
        parts.append(f'<div class="cap" style="left:{x:.0f}px;width:{cw:.0f}px;top:{y1 + 30}px">{name.upper()}</div>')
        sx, sy = pills[i]
        svg.append(arrow(sx, sy + 14, x + cw / 2, y0 - 26, bot + 130))
    return f"""<!doctype html><html><head><meta charset="utf-8"><title>board</title><style>
@font-face{{font-family:GOST;src:url({FONT})}}
html,body{{margin:0}}
body{{width:{W}px;height:{H}px;background:{C['body']};font-family:GOST,sans-serif;position:relative;overflow:hidden}}
body>*{{position:absolute}}
img{{position:absolute;display:block}}
.photo{{border-radius:40px}}
.hdr{{left:0;top:0;width:{W}px;height:{HDR}px;background:{C['light']}}}
.hdrL{{left:0;top:0;height:{HDR}px;padding:0 160px 0 120px;background:{C['hdrl']};color:{C['light']};font-size:58px;line-height:{HDR}px;
  letter-spacing:1px;clip-path:polygon(0 0,100% 0,calc(100% - 96px) 100%,0 100%);white-space:nowrap}}
.hdrR{{top:0;right:0;height:{HDR}px;line-height:{HDR}px;font-size:56px;color:{C['dark']};letter-spacing:1px;text-align:center;white-space:nowrap}}
.plate{{background:{C['plate']};border-radius:110px}}
.plbl{{position:absolute;left:0;right:0;bottom:34px;text-align:center;font-size:54px;color:{C['dark']};letter-spacing:1px}}
.box{{background:{C['dark']};border-radius:110px}}
sup{{font-size:.6em;vertical-align:.7em;line-height:0}}
.call{{background:{C['light']};border-radius:40px;color:{C['dark']};font-size:50px;display:flex;align-items:center;
  justify-content:center;text-align:center;line-height:1.1;box-sizing:border-box}}
.cap{{height:56px;line-height:58px;text-align:center;font-size:54px;color:{C['light']};letter-spacing:1px}}
svg{{left:0;top:0}}
</style></head><body>
<div class="hdr"></div>
<div class="hdrL" id="hl">{TITLE}</div>
<div class="hdrR" id="hr">{SUBTITLE}</div>
{''.join(parts)}
<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><marker id="chev" viewBox="-14 -14 28 28" markerWidth="8" markerHeight="8" orient="auto" markerUnits="strokeWidth">
<path d="M-9,-9 L3,0 L-9,9" fill="none" stroke="{C['light']}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
{''.join(svg)}
</svg>
<script>
const hl = document.getElementById("hl"), hr = document.getElementById("hr");
document.fonts.ready.then(async () => {{
  const x = hl.getBoundingClientRect().right - 48;
  hr.style.left = x + "px";
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {{}})));
  document.title = "done";
}});
</script>
</body></html>"""


if __name__ == "__main__":
    Path(sys.argv[2]).write_text(build(Path(sys.argv[1]).resolve(), len(sys.argv) > 3), encoding="utf-8")
