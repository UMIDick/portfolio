"""Планшет-обложка А3 (2560 × 1811) в стиле обложки «Музыкальной школы»: шапка, фасады линиями из model.glb
на светлой полосе с подписями, аксонометрия на светлой плашке, плашки «состав фасада» с пунктирными стрелками.

Запуск: python make_board.py <slug> <папка с картинками> <out.html>
Картинки (board-render.html + board-shots.mjs): <slug>-elev-*.png, <slug>-axo.png.
Дальше: board-shots.mjs снимает страницу 2560 × 1811 → PNG → JPG (to_jpg в конце этого файла, аргумент --jpg).
"""
import sys
from pathlib import Path

from PIL import Image

FONT = "file:///C:/Claude/portfolio/site/public/fonts/GOST_A.ttf"
W, H = 2560, 1811
HDR = 84

PROJECTS = {
    "datacentr": dict(
        body="#152839", light="#859fc0", hdrl="#334e63", plate="#94abc9", callout="#859fc0", dark="#0f2234",
        title="ЦЕНТР ОБРАБОТКИ ДАННЫХ", subtitle="НАВЕСНОЙ ВЕНТИЛИРУЕМЫЙ ФАСАД ИЗ КАССЕТ АКП",
        layout="school",
        elevs=[("datacentr-elev-a.png", "ФАСАД A"), ("datacentr-elev-d.png", "ФАСАД D")],
        caption="СОСТАВ ФАСАДА",
        callouts_l=["Кассеты АКП 4 мм, белые (W)", "Кассеты АКП, серые (G)", "Угловые кассеты"],
        callouts_r=["Кровля: экраны чиллеров и шахты ДГУ", "Жалюзи, узел K-33", "Витражи"],
    ),
    "nukus": dict(
        body="#3c2827", light="#bd9f83", hdrl="#634743", plate="#c7ab91", callout="#bd9f83", dark="#2e1f1e",
        title="ЖИЛОЙ КОМПЛЕКС NUKUS", subtitle="НАВЕСНОЙ ВЕНТИЛИРУЕМЫЙ ФАСАД ЖИЛОЙ БАШНИ",
        layout="tall",
        elevs=[("nukus-elev-s.png", "ФАСАД ЮЖНЫЙ"), ("nukus-elev-e.png", "ФАСАД ВОСТОЧНЫЙ")],
        caption="СОСТАВ ФАСАДА",
        callouts_l=["Металлокассеты 1 мм, белые", "Металлокассеты, чёрные", "Откосы и отливы окон",
                    "Ограждения лоджий, триплекс", "Надстройка: машинное помещение", "Стилобат 1-3 этажей"],
        callouts_r=[],
    ),
}


def size(p):
    return Image.open(p).size


def arrow(x0, y0, x1, y1, bend, color):
    """Пунктирная S-кривая от (x0, y0) к (x1, y1) со «шевроном» на конце."""
    dx = x1 - x0
    c1 = (x0 + dx * 0.35, y0 + bend)
    c2 = (x1 - dx * 0.35, y1 - bend)
    return (f'<path d="M{x0:.0f},{y0:.0f} C{c1[0]:.0f},{c1[1]:.0f} {c2[0]:.0f},{c2[1]:.0f} {x1:.0f},{y1:.0f}" '
            f'fill="none" stroke="{color}" stroke-width="6.5" stroke-dasharray="26 17" stroke-linecap="round" '
            f'marker-end="url(#chev)"/>')


def build(slug, src: Path):
    c = PROJECTS[slug]
    parts, svg = [], []
    if c["layout"] == "school":
        # Фасады в верхней полосе (центры на ¼ и ¾ ширины), стоят на светлой полосе с подписями
        k = 1.0
        bar_y, bar_h = 0, 56
        hs = [size(src / f)[1] * k for f, _ in c["elevs"]]
        top = HDR + 48
        bar_y = top + max(hs)
        for (f, label), cx in zip(c["elevs"], (W * 0.25, W * 0.75)):
            w, h = (v * k for v in size(src / f))
            parts.append(f'<img src="{(src / f).as_uri()}" style="left:{cx - w / 2:.0f}px;top:{bar_y - h:.0f}px;width:{w:.0f}px">')
            parts.append(f'<div class="lbl" style="left:{cx - 500:.0f}px;top:{bar_y:.0f}px;width:1000px">{label}</div>')
        parts.insert(0, f'<div class="bar" style="left:0;top:{bar_y:.0f}px;width:{W}px;height:{bar_h}px"></div>')
        # Плашка с аксонометрией по центру нижней части
        aw, ah = size(src / f"{slug}-axo.png")
        area_top, area_bot = bar_y + bar_h + 50, H - 120
        ph = area_bot - area_top
        s = (ph - 70) / ah
        pw = aw * s + 150
        px0 = W / 2 - pw / 2
        parts.append(f'<div class="plate" style="left:{px0:.0f}px;top:{area_top:.0f}px;width:{pw:.0f}px;height:{ph:.0f}px">'
                     f'<img src="{(src / f"{slug}-axo.png").as_uri()}" style="left:{(pw - aw * s) / 2:.0f}px;top:35px;width:{aw * s:.0f}px"></div>')
        parts.append(f'<div class="cap" style="left:0;width:{W}px;top:{H - 92}px">{c["caption"]}</div>')
        # Плашки по сторонам, стрелки от плашки с макетом
        cw, chh = 560, 128
        ys = [area_top + ph * t for t in (0.13, 0.5, 0.87)]
        for side, items in (("l", c["callouts_l"]), ("r", c["callouts_r"])):
            for i, (text, y) in enumerate(zip(items, ys)):
                x = 150 if side == "l" else W - 150 - cw
                parts.append(f'<div class="call" style="left:{x}px;top:{y - chh / 2:.0f}px;width:{cw}px;height:{chh}px">{text}</div>')
                sx = px0 - 10 if side == "l" else px0 + pw + 10
                sy = area_top + ph * (0.3 + 0.2 * i)
                ex = x + cw + 34 if side == "l" else x - 34
                ey = y + (36 if i == 0 else -36 if i == 2 else 0)
                svg.append(arrow(sx, sy, ex, ey, (-1) ** i * 130, c["light"]))
    else:
        # Высокое здание: фасады слева на светлой полосе, справа — плашка с аксонометрией, плашки столбцом
        k = 1.0
        bar_y, bar_h = H - 150, 56
        x = 60
        gap = 70
        for f, label in c["elevs"]:
            w, h = (v * k for v in size(src / f))
            parts.append(f'<img src="{(src / f).as_uri()}" style="left:{x:.0f}px;top:{bar_y - h:.0f}px;width:{w:.0f}px">')
            parts.append(f'<div class="lbl" style="left:{x + w / 2 - 400:.0f}px;top:{bar_y:.0f}px;width:800px">{label}</div>')
            x += w + gap
        left_w = x - gap + 60
        parts.insert(0, f'<div class="bar" style="left:0;top:{bar_y:.0f}px;width:{left_w:.0f}px;height:{bar_h}px"></div>')
        aw, ah = size(src / f"{slug}-axo.png")
        pw = 600
        s = (pw - 110) / aw
        ph = ah * s + 120
        px0 = W - 70 - pw
        ptop = (HDR + bar_y + bar_h) / 2 - ph / 2
        parts.append(f'<div class="plate" style="left:{px0:.0f}px;top:{ptop:.0f}px;width:{pw:.0f}px;height:{ph:.0f}px">'
                     f'<img src="{(src / f"{slug}-axo.png").as_uri()}" style="left:55px;top:60px;width:{aw * s:.0f}px"></div>')
        cw, chh = 440, 118
        cx0 = left_w + 50
        items = c["callouts_l"]
        y0, y1 = ptop + 70, ptop + ph - 70
        for i, text in enumerate(items):
            y = y0 + (y1 - y0) * i / (len(items) - 1)
            parts.append(f'<div class="call" style="left:{cx0:.0f}px;top:{y - chh / 2:.0f}px;width:{cw}px;height:{chh}px">{text}</div>')
            sy = ptop + ph * (0.18 + 0.64 * i / (len(items) - 1))
            svg.append(arrow(px0 - 12, sy, cx0 + cw + 34, y, (-1) ** i * 60, c["light"]))
        parts.append(f'<div class="cap" style="left:{left_w:.0f}px;width:{W - left_w:.0f}px;top:{bar_y + 2:.0f}px">{c["caption"]}</div>')

    return f"""<!doctype html><html><head><meta charset="utf-8"><title>board</title><style>
@font-face{{font-family:GOST;src:url({FONT})}}
html,body{{margin:0}}
body{{width:{W}px;height:{H}px;background:{c['body']};font-family:GOST,sans-serif;position:relative;overflow:hidden}}
body>*{{position:absolute}}
img{{position:absolute;display:block}}
.hdr{{left:0;top:0;width:{W}px;height:{HDR}px;background:{c['light']}}}
.hdrL{{left:0;top:0;height:{HDR}px;padding:0 160px 0 120px;background:{c['hdrl']};color:{c['light']};font-size:58px;line-height:{HDR}px;
  letter-spacing:1px;clip-path:polygon(0 0,100% 0,calc(100% - 96px) 100%,0 100%);white-space:nowrap}}
.hdrR{{top:0;right:0;height:{HDR}px;line-height:{HDR}px;font-size:56px;color:{c['dark']};letter-spacing:1px;text-align:center;white-space:nowrap}}
.bar{{background:{c['light']}}}
.lbl{{height:56px;line-height:58px;text-align:center;font-size:54px;color:{c['dark']};letter-spacing:1px}}
.plate{{background:{c['plate']};border-radius:110px}}
.call{{background:{c['callout']};border-radius:40px;color:{c['dark']};font-size:44px;display:flex;align-items:center;
  justify-content:center;text-align:center;line-height:1.08;padding:0 26px;box-sizing:border-box}}
.cap{{height:56px;line-height:58px;text-align:center;font-size:54px;color:{c['light']};letter-spacing:1px}}
svg{{left:0;top:0}}
</style></head><body>
<div class="hdr"></div>
<div class="hdrL" id="hl">{c['title']}</div>
<div class="hdrR" id="hr">{c['subtitle']}</div>
{''.join(parts)}
<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><marker id="chev" viewBox="-14 -14 28 28" markerWidth="8" markerHeight="8" orient="auto" markerUnits="strokeWidth">
<path d="M-9,-9 L3,0 L-9,9" fill="none" stroke="{c['light']}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
{''.join(svg)}
</svg>
<script>
// Подзаголовок — по центру светлой части шапки справа от тёмной трапеции
const hl = document.getElementById("hl"), hr = document.getElementById("hr");
document.fonts.ready.then(async () => {{
  const x = hl.getBoundingClientRect().right - 48;
  hr.style.left = x + "px";
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {{}})));
  document.title = "done";
}});
</script>
</body></html>"""


def to_jpg(png, jpg):
    Image.open(png).convert("RGB").save(jpg, quality=88, optimize=True, progressive=True)


if __name__ == "__main__":
    if sys.argv[1] == "--jpg":
        to_jpg(sys.argv[2], sys.argv[3])
    else:
        Path(sys.argv[3]).write_text(build(sys.argv[1], Path(sys.argv[2]).resolve()), encoding="utf-8")
