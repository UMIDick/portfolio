"""Листы для альбома из снимков layout-shots.mjs.
python sheets.py <папка снимков> <папка альбома>   (альбом шага 2 — «Итоги/Step 02 — фото»)
  кадры анимации — одна картинка 4×2 с подписью времени; сравнения вариантов — рядом по три; остальное — JPEG."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = r"C:/Windows/Fonts/segoeui.ttf"  # у GOST_A нет «—» и «★»
SYM = r"C:/Windows/Fonts/seguisym.ttf"
BG = (22, 22, 30)
INK = (233, 233, 237)
DIM = (170, 170, 185)
STAR = (192, 138, 165)


def text(dr, xy, s, font, sym, fill):
    x, y = xy
    for i, part in enumerate(s.split("★")):
        if i:
            dr.text((x, y), "★", font=sym, fill=fill)
            x += dr.textlength("★", font=sym)
        dr.text((x, y), part, font=font, fill=fill)
        x += dr.textlength(part, font=font)


def sheet(cells, cols, title, out, cell_w, size=30):
    """cells: [(картинка, подпись, выделить)] — сетка cols колонок, картинки ужаты до cell_w."""
    font, sym = ImageFont.truetype(FONT, size), ImageFont.truetype(SYM, size)
    tfont = ImageFont.truetype(FONT, size + 6)
    ims = []
    for path, label, hi in cells:
        im = Image.open(path).convert("RGB")
        im = im.resize((cell_w, round(im.height * cell_w / im.width)), Image.LANCZOS)
        ims.append((im, label, hi))
    cell_h = max(im.height for im, _, _ in ims)
    pad, lab, top = 24, size + 22, size + 46
    rows = (len(ims) + cols - 1) // cols
    W = cols * cell_w + (cols + 1) * pad
    H = top + rows * (lab + cell_h + pad)
    img = Image.new("RGB", (W, H), BG)
    dr = ImageDraw.Draw(img)
    text(dr, (pad, 14), title, tfont, ImageFont.truetype(SYM, size + 6), INK)
    for i, (im, label, hi) in enumerate(ims):
        r, c = divmod(i, cols)
        x = pad + c * (cell_w + pad)
        y = top + r * (lab + cell_h + pad)
        text(dr, (x, y), label, font, sym, STAR if hi else DIM)
        img.paste(im, (x, y + lab))
    img.save(out, quality=88)
    print(Path(out).name, img.size)


def main():
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    dst.mkdir(parents=True, exist_ok=True)
    s = lambda n: src / f"{n}.png"
    names = {"А": "А ★ — школа, башня, квартира | Datacentr, Nukus",
             "Б": "Б — порядок 1а: школа, Datacentr, Nukus | башня, квартира",
             "В": "В — как А + лёгкое перекрытие рядов"}
    sheet([(s(f"1920 {v}"), names[v], v == "А") for v in "АБВ"], 3,
          "Раскладка «олимпийские кольца» — 3 варианта, 1920×1080", dst / "01 три варианта — 1920.jpg", 900)
    sheet([(s(f"1366 {v}"), names[v], v == "А") for v in "АБВ"], 3,
          "Те же варианты на ноутбуке 1366×768 — экран проектов влезает целиком", dst / "02 три варианта — 1366.jpg", 900)
    frames = sorted(src.glob("кадр 1920 А *.png"), key=lambda p: float(p.stem.split()[-2]))
    sheet([(f, f"{f.stem.split()[-2]} с", False) for f in frames], 4,
          "Анимация появления (А ★): карточка выходит в центре и уезжает на место — края, низ, середина",
          dst / "03 анимация появления — кадры.jpg", 640)
    sheet([(s("1920 А — под курсором tower"), "под курсором верхняя (башня)", True),
           (s("1920 А — под курсором datacentr"), "под курсором нижняя (Datacentr)", True),
           (s("1920 А — фокус с клавиатуры school"), "рамка фокуса с клавиатуры (Tab)", True)], 3,
          "Под курсором и с клавиатуры: карточка поверх соседей, рамка не обрезана", dst / "04 под курсором и фокус.jpg", 900)
    sheet([(s("1366 А"), "1366×768 (окно 1366×768)", True), (s("1366x641 А"), "1366×641 (браузер на ноутбуке 1366×768)", True)], 2,
          "Ноутбук: два ряда всегда влезают по высоте — карточка 271 и 208 px", dst / "05 ноутбук — по высоте.jpg", 1100)
    # телефон — только начало раздела (две карточки), иначе картинка очень длинная
    phone = Image.open(s("390 А"))
    phone.crop((0, 0, phone.width, min(phone.height, 1500))).save(src / "_390 А — начало.png")
    sheet([(s("768 А"), "768 px (планшет) — 3 + 2", True), (s("600 А"), "600 px — 2 + 2 + 1", True),
           (src / "_390 А — начало.png", "390 px (телефон) — одна колонка", True)], 3,
          "Планшет и телефон", dst / "06 планшет и телефон.jpg", 620)
    sheet([(s("1920 В — под курсором tower"), "В: верхняя под курсором выходит поверх нижних", False)], 1,
          "Вариант В — перекрытие закрывает низ верхних карточек (номера листов)", dst / "07 вариант В — под курсором.jpg", 1400)


if __name__ == "__main__":
    main()
