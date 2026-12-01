#!/usr/bin/env python3
"""
PDF-портфолио для откликов (студии, hh, Telegram): A3 альбомный, 20 страниц, в стиле сайта.

Собирается из контента и картинок сайта (site/content, site/public) — тексты и кадры те же, что на страницах:
обложка → кто я → Datacentr (7 досок) → Nukus towers (6 досок) → квартира (2) → школа (2) → резюме (1).
Разделы Datacentr и Nukus — доски А3 из Illustrator во всю страницу (content/sheets/<slug>.json, кладёт
`npm run boards`); прежние текстовые страницы кейсов (начало, главы по 2, финал) — с флагом --text-cases.

    python scripts/make-portfolio-pdf.py               # обе версии в ../cv (папка не в git)
    python scripts/make-portfolio-pdf.py --only light  # одна версия
    python scripts/make-portfolio-pdf.py --date 2026-12-01 --out D:/tmp --previews <папка>
    python scripts/make-portfolio-pdf.py --text-cases  # кейсы текстовыми страницами, как до досок

Версии: полная (картинки ~200 dpi на листе, цель ≤ 20 МБ) и лёгкая (~110 dpi, цель ≤ 8 МБ).
Картинки ужимаются под свой размер на странице (размеры считает этот скрипт), шрифт GOST Type A вшит в HTML.
Текстовые блоки фиксированной высоты (.fit) при переполнении сами уменьшают кегль (до 78 %); если и так не влезло —
на странице появится красная метка OVERFLOW, и скрипт напишет об этом.
HTML → PDF: Chromium из Playwright (%LOCALAPPDATA%/ms-playwright/chromium-*/chrome-win64/chrome.exe), иначе Edge
(путь можно задать CHROME). Нужны Pillow и pymupdf (pip install pillow pymupdf).
Фото для «Кто я» и резюме — ../cv/assets/photo.jpg (нет файла — страницы без фото).
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import glob
import html
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

SITE = Path(os.environ.get("PORTFOLIO_SITE") or Path(__file__).resolve().parents[1])
PUBLIC = SITE / "public"
CONTENT = SITE / "content"
CV = SITE.parent / "cv"
PHOTO = CV / "assets" / "photo.jpg"
NAME_FILE = "Umid_Shamsiddinov_Portfolio"

# Версии: dpi картинок на листе (чертёжные листы — ×SHEET_DPI_K), качество JPEG
VERSIONS = {
    "full": {"dpi": 200, "q": 85, "suffix": ""},
    # board_k — множитель dpi для досок во всю страницу (у полной упирается в 3000 px исходника)
    "light": {"dpi": 110, "q": 72, "suffix": "_light", "board_k": 1.2},
}
SHEET_DPI_K = 1.35

# Лист A3 альбомный, мм
PW, PH = 420, 297
MX, MT, MB = 22, 16, 18
CW, CH = PW - 2 * MX, PH - MT - MB  # 376 × 263

BG = "#161826"
WHITE = "#e9e9ed"

# Кадры глав для PDF (номера кадров из site/content/cases/*.json; не больше трёх на главу)
PICKS = {
    "datacentr": [["17", "21", "33"], ["45", "46", "22"], ["47"], ["48", "36"],
                  ["18", "25", "26"], ["19", "20", "28"], ["32", "29", "24"], ["09", "10", "40"]],
    "nukus": [["14", "15", "41"], ["12"], ["32", "11", "34"], ["36", "37", "05"],
              ["10", "38", "40"], ["21", "24", "29"]],
}
# Листы альбомов на второй странице квартиры и школы
SHEET_PICKS = {"flat": [9, 16, 18, 27], "school": [3, 11, 13, 14]}

# Цифры на странице «Кто я»: (значение, подпись)
WHO_NUMBERS = [
    ("8 101", "кассета АКП в модели Revit — ни одной поставленной руками"),
    ("385", "типоразмеров кассет — раскрой без ручной рутины"),
    ("29", "команд в моём плагине AutoCAD «Кассеты»"),
    ("25", "этажей башни в Нукусе — своя модель за 11 дней"),
]

WHO_LINES = [
    "Архитектор-проектировщик и дизайнер интерьеров из Ташкента. Бакалавр архитектуры и градостроительства "
    "(Kimyo International University).",
    "В бюро Archivista выпускаю рабочую документацию фасадов: дата-центр из 8 101 кассеты АКП "
    "и 25-этажная жилая башня в Нукусе.",
    "Рутину автоматизирую сам: плагин AutoCAD «Кассеты» на 29 команд и скрипты Revit API — "
    "модели и листы без ручной расстановки.",
]


def esc(s) -> str:
    return html.escape(str(s or ""), quote=True)


def rgba(hex_color: str, a: float) -> str:
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return f"rgba({r},{g},{b},{a})"


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


# ── картинки ─────────────────────────────────────────────────────────────────

class Images:
    """Ужимает картинку под её размер на странице (мм × dpi) и кладёт в папку сборки."""

    def __init__(self, folder: Path, dpi: int, q: int):
        self.folder, self.dpi, self.q = folder, dpi, q
        folder.mkdir(parents=True, exist_ok=True)
        self.cache: dict[tuple, str] = {}

    def url(self, src: Path, w_mm: float, k: float = 1.0) -> str:
        px = max(64, math.ceil(w_mm / 25.4 * self.dpi * k))
        key = (str(src), px)
        if key in self.cache:
            return self.cache[key]
        im = Image.open(src)
        alpha = im.mode in ("RGBA", "LA", "P") and src.suffix.lower() == ".png"
        im = im.convert("RGBA" if alpha else "RGB")
        if im.width > px:
            im = im.resize((px, round(im.height * px / im.width)), Image.LANCZOS)
        # Две папки вверх: у досок разных проектов одинаковые имена (datacentr/sheets/01.jpg и nukus/sheets/01.jpg)
        stem = f"{src.parent.parent.name}-{src.parent.name}-{src.stem}-{px}"
        if alpha:
            out = self.folder / f"{stem}.png"
            im.save(out, optimize=True)
        else:
            out = self.folder / f"{stem}.jpg"
            im.save(out, quality=self.q, optimize=True, subsampling=2 if self.q < 80 else 0)
        u = out.resolve().as_uri()
        self.cache[key] = u
        return u


def site_file(src: str) -> Path:
    return PUBLIC / src.lstrip("/")


def aspect(f: dict) -> float:
    if f.get("width") and f.get("height"):
        return f["width"] / f["height"]
    with Image.open(site_file(f["src"])) as im:
        return im.width / im.height


# ── раскладка кадров в прямоугольник ─────────────────────────────────────────

def splits(n: int, rows: int):
    """Все разбиения n элементов (по порядку) на rows непустых рядов."""
    if rows == 1:
        yield [(0, n)]
        return
    for i in range(1, n - rows + 2):
        for rest in splits(n - i, rows - 1):
            yield [(0, i)] + [(a + i, b + i) for a, b in rest]


def arrange(items: list[dict], W: float, H: float, gap: float = 4, cap: float = 5.5):
    """Выравнивает кадры рядами по ширине W и вписывает в высоту H. Возвращает [(ряд, высота)]."""
    best = None
    n = len(items)
    for k in range(1, min(n, 3) + 1):
        for sp in splits(n, k):
            groups = [items[a:b] for a, b in sp]
            hs = [(W - gap * (len(g) - 1)) / sum(it["a"] for it in g) for g in groups]
            avail = H - gap * (k - 1) - cap * k
            s = min(1.0, avail / sum(hs))
            hs = [h * s for h in hs]
            areas = [it["a"] * h * h for g, h in zip(groups, hs) for it in g]
            score = sum(areas) * (min(areas) / max(areas)) ** 0.25
            if best is None or score > best[0]:
                best = (score, list(zip(groups, hs)))
    return best[1]


def frames_html(items: list[dict], W: float, H: float, imgs: Images, k: float = 1.0, cap: float = 5.5,
                gap: float = 4) -> str:
    if not items:
        return ""
    for it in items:
        it["a"] = aspect(it)
    rows = arrange(items, W, H, gap=gap, cap=cap)
    out = []
    for group, h in rows:
        cells = []
        for it in group:
            w = it["a"] * h
            chip = f'<span class="chip">{esc(it["chip"])}</span>' if it.get("chip") else ""
            capt = f'<figcaption style="width:{w:.2f}mm">{esc(it.get("caption"))}</figcaption>' if cap else ""
            cells.append(
                f'<figure style="width:{w:.2f}mm"><div class="ph" style="width:{w:.2f}mm;height:{h:.2f}mm">'
                f'<img src="{imgs.url(site_file(it["src"]), w, k)}" style="width:{w:.2f}mm;height:{h:.2f}mm">{chip}</div>'
                f'{capt}</figure>')
        out.append(f'<div class="frow" style="gap:{gap}mm">{"".join(cells)}</div>')
    return f'<div class="frames" style="width:{W}mm;height:{H}mm;gap:{gap}mm">{"".join(out)}</div>'


def case_frames(case: dict) -> dict[str, dict]:
    """Все кадры кейса по номеру (включая пары «было / стало»)."""
    found: dict[str, dict] = {}

    def add(f, chip=None):
        if f and f.get("frame") and f["frame"] not in found:
            found[f["frame"]] = {**f, **({"chip": chip} if chip else {})}

    add(case.get("hero"))
    sections = list(case.get("chapters", [])) + [case.get("scope") or {}]
    for ch in sections:
        for row in ch.get("rows", []):
            for cell in row:
                if "before" in cell:
                    add(cell["before"], "Было")
                    add(cell["after"], "Стало")
                else:
                    add(cell)
    return found


# ── страницы ─────────────────────────────────────────────────────────────────

def page(body: str, ink: str, project: str = "", cls: str = "") -> dict:
    return {"body": body, "ink": ink, "project": project, "cls": cls}


def numbers_html(nums: list[dict]) -> str:
    cells = "".join(f'<div class="num"><b>{esc(n["value"])}</b><span>{esc(n["label"])}</span></div>' for n in nums)
    return f'<div class="nums glass">{cells}</div>'


def opener(slug: str, title: str, case: dict, ink: str, imgs: Images) -> dict:
    hero = case["hero"]
    a = aspect(hero)
    hh = CH
    hw = a * hh
    if hw > 190:
        hw, hh = 190, 190 / a
    lw = CW - hw - 14
    meta = "".join(f'<div class="meta"><div class="lbl">{esc(m["label"])}</div><p>{esc(m["value"])}</p></div>'
                   for m in case.get("meta", []))
    body = f'''
<div class="opener" style="grid-template-columns:{lw:.1f}mm {hw:.1f}mm">
  <div class="fit otext" data-id="{slug}-opener" style="height:{CH}mm">
    <div class="kicker">{esc(case.get("kicker"))}</div>
    <h1 class="ptitle">{esc(title)}</h1>
    <p class="lead">{esc(case.get("lead"))}</p>
    {numbers_html(case.get("numbers", []))}
    <div class="metas">{meta}</div>
  </div>
  <figure class="hero" style="width:{hw:.1f}mm">
    <div class="ph" style="width:{hw:.1f}mm;height:{hh:.1f}mm"><img src="{imgs.url(site_file(hero["src"]), hw)}" style="width:{hw:.1f}mm;height:{hh:.1f}mm"></div>
    <figcaption>{esc(hero.get("caption"))}</figcaption>
  </figure>
</div>'''
    return page(body, ink, title)


def chapter_band(slug: str, idx: int, ch: dict, picks: list[str], frames: dict, h: float, imgs: Images) -> str:
    tw = 146
    fw = CW - tw - 12
    parts = []
    for key, label in (("context", "Контекст"), ("challenge", "Трудность"), ("did", "Что сделал")):
        if ch.get(key):
            parts.append(f'<div class="lbl">{label}</div><p>{esc(ch[key])}</p>')
    if ch.get("result"):
        parts.append(f'<div class="result"><div class="lbl">Результат</div><p>{esc(ch["result"])}</p></div>')
    items = [dict(frames[p]) for p in picks if p in frames]
    missing = [p for p in picks if p not in frames]
    if missing:
        print(f"  ! {slug} гл. {idx}: нет кадров {missing}", file=sys.stderr)
    return f'''
<section class="band" style="height:{h:.1f}mm;grid-template-columns:{tw}mm {fw}mm">
  <div class="fit btext" data-id="{slug}-ch{idx}" style="height:{h:.1f}mm">
    <div class="chhead"><span class="chnum">{idx:02d}</span><h2>{esc(ch["title"])}</h2></div>
    {"".join(parts)}
  </div>
  {frames_html(items, fw, h, imgs)}
</section>'''


def chapter_pages(slug: str, title: str, case: dict, ink: str, imgs: Images) -> list[dict]:
    chapters = [c for c in case["chapters"] if c.get("did")]
    frames = case_frames(case)
    picks = PICKS[slug]
    gap = 9
    h = (CH - gap) / 2
    pages = []
    for i in range(0, len(chapters), 2):
        bands = [chapter_band(slug, j + 1, chapters[j], picks[j], frames, h, imgs)
                 for j in range(i, min(i + 2, len(chapters)))]
        body = f'<div class="bands" style="gap:{gap}mm">{"<div class=rule></div>".join(bands)}</div>'
        pages.append(page(body, ink, title))
    return pages


def finale_page(slug: str, title: str, case: dict, ink: str, imgs: Images) -> dict:
    """Datacentr: «На стройке» + объём работ, хронология, чему научился."""
    fin = next((c for c in case["chapters"] if not c.get("did")), None)
    frames = [cell for row in (fin or {}).get("rows", []) for cell in row]
    top = 112
    head = 20
    cols_h = CH - top - head - 10
    scope = "".join(f"<li>{esc(x)}</li>" for x in (case.get("scope") or {}).get("items", []))
    tl = "".join(f'<li><b>{esc(t["when"])}</b><span>{esc(t["what"])}</span></li>' for t in case.get("timeline", []))
    les = "".join(f'<div class="lesson"><h3>{esc(x["title"])}</h3><p>{esc(x["text"])}</p></div>'
                  for x in case.get("lessons", []))
    cw = (CW - 2 * 8) / 3
    body = f'''
<div class="finale">
  <div class="fhead" style="height:{head}mm"><div class="kicker">{esc((fin or {}).get("label", ""))}</div>
    <h2 class="ftitle">{esc((fin or {}).get("title", ""))}</h2><p class="ftext">{esc((fin or {}).get("text", ""))}</p></div>
  {frames_html([dict(f) for f in frames], CW, top, imgs)}
  <div class="cols3" style="height:{cols_h:.1f}mm;grid-template-columns:repeat(3,{cw:.1f}mm)">
    <div class="glass fit col" data-id="{slug}-scope" style="height:{cols_h:.1f}mm"><div class="lbl">Объём работ</div><ul class="scope">{scope}</ul></div>
    <div class="glass fit col" data-id="{slug}-timeline" style="height:{cols_h:.1f}mm"><div class="lbl">Хронология</div><ul class="tl">{tl}</ul></div>
    <div class="glass fit col" data-id="{slug}-lessons" style="height:{cols_h:.1f}mm"><div class="lbl">Чему научился</div>{les}</div>
  </div>
</div>'''
    return page(body, ink, title)


def sheet_project_pages(proj: dict, sheets: list[dict], imgs: Images) -> list[dict]:
    slug, title, ink = proj["slug"], proj["title"], proj["palette"]["ink"]
    cover = proj["cover"]
    a = cover["width"] / cover["height"]
    cw_ = 240
    chh = cw_ / a
    if chh > CH - 12:
        chh = CH - 12
        cw_ = chh * a
    lw = CW - cw_ - 14
    listing = "".join(f'<li><b>{s["number"]:02d}</b><span>{esc(s["title"])}</span></li>' for s in sheets)
    p1 = f'''
<div class="sp1" style="grid-template-columns:{lw:.1f}mm {cw_:.1f}mm">
  <div class="fit otext" data-id="{slug}-intro" style="height:{CH}mm">
    <div class="kicker">{esc(proj.get("kind"))} · {len(sheets)} листов А3</div>
    <h1 class="ptitle sm">{esc(title)}</h1>
    <p class="lead">{esc(proj.get("description"))}</p>
    <div class="lbl">Состав альбома</div>
    <ul class="sheetlist{' two' if len(sheets) > 16 else ''}">{listing}</ul>
  </div>
  <figure class="hero" style="width:{cw_:.1f}mm">
    <div class="ph" style="width:{cw_:.1f}mm;height:{chh:.1f}mm"><img src="{imgs.url(site_file(cover["src"]), cw_, SHEET_DPI_K)}" style="width:{cw_:.1f}mm;height:{chh:.1f}mm"></div>
    <figcaption>Презентационный лист проекта</figcaption>
  </figure>
</div>'''
    by_n = {s["number"]: s for s in sheets}
    picked = [by_n[n] for n in SHEET_PICKS[slug] if n in by_n]
    gap = 8
    cell_w = (CW - gap) / 2
    cell_h = (CH - gap) / 2 - 6
    cells = []
    for s in picked:
        sa = s["width"] / s["height"]
        w, h = cell_w, cell_w / sa
        if h > cell_h:
            h, w = cell_h, cell_h * sa
        cells.append(
            f'<figure style="width:{cell_w:.1f}mm"><div class="ph sheet" style="width:{w:.1f}mm;height:{h:.1f}mm">'
            f'<img src="{imgs.url(site_file(s["src"]), w, SHEET_DPI_K)}" style="width:{w:.1f}mm;height:{h:.1f}mm"></div>'
            f'<figcaption style="width:{w:.1f}mm">Лист {s["number"]:02d} · {esc(s["title"])}</figcaption></figure>')
    p2 = f'<div class="sgrid" style="grid-template-columns:repeat(2,{cell_w:.1f}mm);gap:{gap}mm">{"".join(cells)}</div>'
    return [page(p1, ink, title), page(p2, ink, title)]


def board_page(proj: dict, board: dict, imgs: Images) -> dict:
    """Доска А3 из Illustrator во всю страницу: у неё своя шапка, фон и номер — подвала нет."""
    src = imgs.url(site_file(board["src"]), PW, getattr(imgs, "board_k", SHEET_DPI_K))
    alt = f'{proj["title"]} — доска {board["number"]:02d}. {board["title"]}'
    return page(f'<img class="board" src="{src}" alt="{esc(alt)}">', proj["palette"]["ink"], proj["title"], "pboard")


def contacts_html(c: dict) -> str:
    tg = c.get("telegram") or {}
    email = c.get("email")
    out = []
    if tg:
        out.append(f'<a class="pill glass" href="{esc(tg.get("url"))}"><span class="lbl">Telegram</span>{esc(tg.get("handle"))}</a>')
    if email:
        out.append(f'<a class="pill glass" href="mailto:{esc(email)}"><span class="lbl">Email</span>{esc(email)}</a>')
    return f'<div class="contacts">{"".join(out)}</div>'


def cover_page(site: dict, projects: list[dict], imgs: Images) -> dict:
    r = site["resume"]
    tiles = []
    for p in projects:
        tiles.append(f'<div class="tile"><img src="{imgs.url(site_file(p["icon"]["dark"]), 96)}"></div>')
    body = f'''
<div class="cover">
  <div class="cleft">
    <div class="kicker">Портфолио · {esc(site.get("year", ""))}</div>
    <div class="word">PORTFOLIO</div>
    <div class="sub">ARCHITECTURE · INTERIOR · {esc(site.get("year", ""))}</div>
    <div class="cname">{esc(r["name"])}</div>
    <div class="ctag">{esc(r.get("tagline"))}</div>
    <p class="csum">{esc(r.get("summary"))}</p>
    {contacts_html(site.get("contacts", {}))}
  </div>
  <div class="tiles">{"".join(tiles)}</div>
</div>'''
    return page(body, "#c08aa5", "", "pcover")


def who_page(site: dict, projects: list[dict], starts: dict, imgs: Images) -> dict:
    lines = "".join(f'<li><span class="wn">{i:02d}</span><p>{esc(t)}</p></li>' for i, t in enumerate(WHO_LINES, 1))
    photo = (f'<div class="wphoto"><img src="{imgs.url(PHOTO, 100)}"></div>' if PHOTO.exists() else "")
    toc = []
    for p in projects:
        a, b = starts.get(p["slug"], (0, 0))
        pages = f"стр. {a}" if a == b else f"стр. {a}–{b}"
        toc.append(f'''<div class="toc glass"><img src="{imgs.url(site_file(p["icon"]["dark"]), 70)}">
<div class="tt">{esc(p["title"])}</div><div class="tk">{esc(p.get("kind"))}</div><div class="tp">{pages}</div></div>''')
    ra = starts.get("resume", (0, 0))[0]
    nums = "".join(f'<div class="wnum"><b>{esc(v)}</b><span>{esc(t)}</span></div>' for v, t in WHO_NUMBERS)
    body = f'''
<div class="who">
  <div class="wtop">
    <div><div class="kicker">Кто я</div><ul class="wlines">{lines}</ul></div>
    {photo}
  </div>
  <div class="wnums">{nums}</div>
  <div class="lbl">Содержание · резюме — стр. {ra}</div>
  <div class="tocs">{"".join(toc)}</div>
</div>'''
    return page(body, "#c08aa5", "Кто я")


def resume_page(site: dict, imgs: Images) -> dict:
    r = site["resume"]
    ed = r.get("education") or {}
    exp = []
    for e in r.get("experience", []):
        projs = "".join(f'<li><b>{esc(p["name"])}</b> — {esc(p["text"])}</li>' for p in e.get("projects", []))
        period = f'<span class="per">{esc(e.get("period"))}</span>' if e.get("period") else ""
        intern = ' <span class="per">стажировка</span>' if e.get("intern") and not e.get("period") else ""
        exp.append(f'<div class="job"><h3>{esc(e["role"])}</h3><div class="co">{esc(e["company"])} {period}{intern}</div>'
                   f'{f"<ul>{projs}</ul>" if projs else ""}</div>')
    tools = []
    for t in r.get("tools", []):
        lvl = int(t.get("level") or 0)
        dots = "".join(f'<i class="{"on" if i < lvl else ""}"></i>' for i in range(5))
        tools.append(f'<div class="tool"><div class="tn"><span>{esc(t["name"])}</span><span class="dots">{dots}</span></div>'
                     f'<p>{esc(t.get("description"))}</p></div>')
    langs = "".join(f'<li><span>{esc(l["name"])}</span><b>{esc(l["level"])}</b></li>' for l in r.get("languages", []))
    photo = f'<img class="rphoto" src="{imgs.url(PHOTO, 70)}">' if PHOTO.exists() else ""
    c3 = (CW - 2 * 10) / 3
    body = f'''
<div class="resume" style="grid-template-columns:{c3 - 18:.1f}mm {c3 + 6:.1f}mm {c3 + 12:.1f}mm">
  <div class="fit rcol" data-id="resume-1" style="height:{CH}mm">
    {photo}
    <div class="kicker">Резюме</div>
    <h1 class="ptitle sm">{esc(r["name"])}</h1>
    <div class="ctag">{esc(r.get("tagline"))}</div>
    <p class="rsum">{esc(r.get("summary"))}</p>
    <div class="lbl">Контакты</div>{contacts_html(site.get("contacts", {}))}
  </div>
  <div class="fit rcol" data-id="resume-2" style="height:{CH}mm"><div class="lbl">Опыт</div>{"".join(exp)}
    <div class="lbl">Образование</div>
    <p class="edu">{esc(ed.get("degree"))}<br>{esc(ed.get("university"))}{(" · " + esc(ed.get("gpa"))) if ed.get("gpa") else ""}</p>
    <div class="lbl">Языки</div><ul class="langs">{langs}</ul>
  </div>
  <div class="fit rcol" data-id="resume-3" style="height:{CH}mm"><div class="lbl">Инструменты</div>{"".join(tools)}</div>
</div>'''
    return page(body, "#7d95bf", "Резюме")


# ── HTML ─────────────────────────────────────────────────────────────────────

CSS = r"""
@page { size: 420mm 297mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #161826; }
body { font-family: "GOST Signs", "GOST Type A", system-ui, sans-serif; color: #e9e9ed; font-size: 10.5pt;
  line-height: 1.42; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
a { color: inherit; text-decoration: none; }
ul { list-style: none; }
h1, h2, h3 { font-weight: 400; }
.page { width: 420mm; height: 297mm; position: relative; overflow: hidden; break-after: page; }
.page:last-child { break-after: auto; }
.inner { position: absolute; left: 22mm; top: 16mm; width: 376mm; height: 263mm; }
.foot { position: absolute; left: 22mm; right: 22mm; bottom: 7.5mm; display: flex; justify-content: space-between;
  font-size: 7.5pt; letter-spacing: .14em; text-transform: uppercase; color: #75798c; }
.foot .fp { color: var(--ink); }
.glass { background: rgba(255,255,255,.055); border: .3mm solid rgba(255,255,255,.1); border-radius: 4mm; }
.kicker { font-size: .78em; letter-spacing: .22em; text-transform: uppercase; color: var(--ink); }
.lbl { font-size: .7em; letter-spacing: .2em; text-transform: uppercase; color: var(--ink); margin: .95em 0 .25em; }
.fit { overflow: hidden; }
.ph { position: relative; border-radius: 2.2mm; overflow: hidden; background: #fff; }
.ph img { display: block; object-fit: cover; }
.ph.sheet { border-radius: 1.2mm; }
figcaption { font-size: 7.2pt; line-height: 1.3; color: #9397ab; margin-top: 1.4mm; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; }
.chip { position: absolute; left: 2mm; top: 2mm; font-size: 7pt; letter-spacing: .16em; text-transform: uppercase;
  padding: .7mm 2mm; border-radius: 1.4mm; background: rgba(22,24,38,.82); color: var(--ink); }
.frames { display: flex; flex-direction: column; align-items: center; justify-content: center; }
.frow { display: flex; justify-content: center; align-items: flex-start; }
.ovf { position: absolute; left: 30mm; top: 4mm; color: #fff; background: #d0103a; font: 14pt sans-serif; padding: 1mm 3mm; }

/* обложка */
.pboard .inner { left: 0; top: 0; width: 420mm; height: 297mm; }
.pboard img.board { display: block; width: 420mm; height: 297mm; object-fit: cover; }
.pcover .inner { display: grid; grid-template-columns: 1fr 206mm; gap: 14mm; align-items: center; }
.cleft { display: flex; flex-direction: column; justify-content: center; height: 100%; }
.cover { display: contents; }
.word { font-size: 70pt; letter-spacing: .14em; line-height: 1; margin-top: 7mm; color: #e9e9ed; }
.sub { font-size: 12pt; letter-spacing: .32em; color: #9397ab; margin-top: 4mm; }
.cname { font-size: 40pt; margin-top: 26mm; line-height: 1.1; }
.ctag { font-size: 16pt; color: var(--ink); margin-top: 2.5mm; }
.csum { font-size: 12.5pt; color: #b2b6ca; margin-top: 3mm; max-width: 140mm; }
.contacts { display: flex; flex-wrap: wrap; gap: 3mm; margin-top: 9mm; }
.pill { display: inline-flex; align-items: baseline; gap: 3mm; padding: 2.6mm 5mm; font-size: 11.5pt; }
.pill .lbl { margin: 0; font-size: 7pt; }
.tiles { display: grid; grid-template-columns: repeat(2, 98mm); gap: 10mm; }
.tile img { width: 98mm; height: 98mm; display: block; }

/* кто я */
.who { display: flex; flex-direction: column; height: 100%; }
.wtop { display: grid; grid-template-columns: 1fr 100mm; gap: 20mm; align-items: start; }
.wlines { margin-top: 10mm; display: flex; flex-direction: column; gap: 10mm; }
.wlines li { display: grid; grid-template-columns: 14mm 1fr; align-items: baseline; }
.wn { color: var(--ink); font-size: 15pt; letter-spacing: .1em; }
.wlines p { font-size: 23pt; line-height: 1.36; }
.wphoto img { width: 100mm; height: 100mm; border-radius: 5mm; display: block; object-fit: cover; }
.who > .lbl { margin-top: 0; margin-bottom: 4mm; }
.wnums { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7mm; margin: auto 0; }
.wnum { border-top: .3mm solid rgba(255,255,255,.12); padding-top: 4mm; }
.wnum b { display: block; font-weight: 400; font-size: 44pt; line-height: 1.05; color: var(--ink); }
.wnum span { display: block; font-size: 12pt; color: #b2b6ca; margin-top: 2mm; max-width: 72mm; }
.tocs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7mm; }
.toc { padding: 5mm; display: grid; grid-template-columns: 26mm 1fr; column-gap: 4mm; align-items: center; }
.toc img { width: 26mm; height: 26mm; grid-row: span 3; }
.tt { font-size: 14pt; }
.tk { font-size: 8.5pt; color: #9397ab; }
.tp { font-size: 8.5pt; color: var(--ink); letter-spacing: .08em; }

/* открывающая страница проекта */
.opener, .sp1 { display: grid; gap: 14mm; height: 100%; align-items: start; }
.otext { font-size: 13pt; }
.ptitle { font-size: 4.2em; line-height: 1.02; margin: .18em 0 .2em; letter-spacing: .01em; }
.ptitle.sm { font-size: 3.1em; }
.lead { font-size: 1.32em; line-height: 1.4; color: #cfd3e5; }
.nums { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.2em .8em; padding: 1.3em 1.2em; margin: 1.6em 0 .6em; }
.num { text-align: center; display: flex; flex-direction: column; }
.num b { font-weight: 400; font-size: 2.35em; line-height: 1.05; color: var(--ink); }
.num span { font-size: .85em; color: #9397ab; margin-top: .3em; }
.metas { display: grid; grid-template-columns: 1fr 1fr; column-gap: 1.6em; }
.meta p { font-size: .9em; line-height: 1.38; color: #cfd3e5; }
.hero figcaption { white-space: normal; }

/* главы */
.bands { display: flex; flex-direction: column; height: 100%; }
.rule { height: 0; border-top: .25mm solid rgba(255,255,255,.1); margin-top: -4.5mm; margin-bottom: 4.5mm; }
.band { display: grid; gap: 12mm; align-items: start; }
.btext { font-size: 12.2pt; }
.chhead { display: grid; grid-template-columns: 2.4em 1fr; align-items: baseline; margin-bottom: .2em; }
.chnum { font-size: 2em; color: var(--ink); line-height: 1; }
.chhead h2 { font-size: 1.55em; line-height: 1.18; }
.btext p { color: #cfd3e5; }
.result { margin-top: .9em; padding: .2em 1em .7em; border-left: .7mm solid var(--ink); background: rgba(255,255,255,.055);
  border-radius: 0 3mm 3mm 0; }
.result p { color: #e9e9ed; }

/* финал Datacentr */
.finale { display: flex; flex-direction: column; height: 100%; gap: 5mm; }
.fhead { display: grid; grid-template-columns: auto auto 1fr; gap: 6mm; align-items: baseline; }
.ftitle { font-size: 24pt; }
.ftext { font-size: 11pt; color: #cfd3e5; }
.cols3 { display: grid; gap: 8mm; }
.col { padding: 1mm 6mm 4mm; font-size: 10.6pt; }
.scope li { padding-left: 1.1em; position: relative; margin-bottom: .45em; color: #cfd3e5; }
.scope li::before { content: ""; position: absolute; left: 0; top: .62em; width: .45em; height: .45em; border-radius: 50%; background: var(--ink); }
.tl li { display: grid; grid-template-columns: 7.6em 1fr; gap: .6em; margin-bottom: .45em; }
.tl b { font-weight: 400; color: var(--ink); }
.tl span { color: #cfd3e5; }
.lesson h3 { font-size: 1.12em; margin: .5em 0 .15em; }
.lesson p { color: #cfd3e5; }

/* квартира / школа */
.sheetlist li { display: grid; grid-template-columns: 2.2em 1fr; font-size: .9em; line-height: 1.5; color: #cfd3e5; }
.sheetlist b { font-weight: 400; color: var(--ink); }
.sheetlist.two { columns: 2; column-gap: 1.4em; }
.sheetlist.two li { break-inside: avoid; }
.sgrid { display: grid; height: 100%; align-content: center; }
.sgrid figure { display: flex; flex-direction: column; align-items: center; }

/* резюме */
.resume { display: grid; gap: 10mm; height: 100%; }
.rcol { font-size: 16pt; }
.rphoto { width: 70mm; height: 70mm; border-radius: 4mm; object-fit: cover; display: block; margin-bottom: 6mm; }
.rcol .ctag { font-size: 1.2em; }
.rsum { color: #cfd3e5; margin-top: .5em; }
.rcol > p, .edu { color: #cfd3e5; }
.rcol > .lbl { margin-top: 1.4em; }
.langs li { display: flex; justify-content: space-between; max-width: 80mm; color: #cfd3e5; }
.langs b { font-weight: 400; color: var(--ink); }
.rcol .contacts { flex-direction: column; align-items: flex-start; margin-top: 1mm; gap: 2.5mm; }
.rcol .pill { font-size: .8em; padding: 2mm 4mm; }
.job { margin-bottom: 1.1em; }
.job h3 { font-size: 1.35em; line-height: 1.2; }
.co { color: var(--ink); margin-top: .15em; }
.per { color: #9397ab; margin-left: .5em; }
.job ul { margin-top: .4em; }
.job li { color: #cfd3e5; margin-bottom: .35em; padding-left: 1em; position: relative; }
.job li::before { content: ""; position: absolute; left: 0; top: .62em; width: .4em; height: .4em; border-radius: 50%; background: var(--ink); }
.job li b { font-weight: 400; color: #e9e9ed; }
.tool { margin-bottom: 1.15em; }
.tn { display: flex; justify-content: space-between; align-items: center; font-size: 1.12em; }
.dots { display: inline-flex; gap: 1.3mm; }
.dots i { width: 2.2mm; height: 2.2mm; border-radius: 50%; border: .25mm solid var(--ink); display: block; }
.dots i.on { background: var(--ink); }
.tool p { color: #b2b6ca; font-size: .88em; margin-top: .15em; }
"""

FIT_JS = r"""
function fitAll() {
  for (const el of document.querySelectorAll('.fit')) {
    let fs = parseFloat(getComputedStyle(el).fontSize); const min = fs * 0.78;
    while (el.scrollHeight > el.clientHeight + 0.5 && fs > min) { fs -= 0.2; el.style.fontSize = fs + 'px'; }
    if (el.scrollHeight > el.clientHeight + 0.5) {
      const m = document.createElement('div'); m.className = 'ovf'; m.textContent = 'OVERFLOW ' + el.dataset.id;
      el.closest('.page').appendChild(m);
    }
  }
  document.documentElement.dataset.fitted = '1';
}
document.fonts.ready.then(fitAll);
"""


def bg_css(ink: str) -> str:
    return (f"background:radial-gradient(ellipse 60% 55% at 6% 0%, {rgba(ink, .17)}, transparent 72%),"
            f"radial-gradient(ellipse 55% 60% at 100% 100%, rgba(125,149,191,.13), transparent 72%),"
            f"radial-gradient(ellipse 40% 45% at 70% 10%, rgba(192,138,165,.07), transparent 70%),{BG}")


def build_html(pages: list[dict], title: str) -> str:
    font = base64.b64encode((PUBLIC / "fonts" / "GOST_A.ttf").read_bytes()).decode()
    total = len(pages)
    out = []
    for i, p in enumerate(pages, 1):
        foot = ("" if p["cls"] in ("pcover", "pboard") else
                f'<div class="foot"><span>Умид Шамсиддинов · Портфолио</span><span class="fp">{esc(p["project"])}</span>'
                f'<span>{i:02d} / {total:02d}</span></div>')
        out.append(f'<div class="page {p["cls"]}" style="--ink:{p["ink"]};{bg_css(p["ink"])}">'
                   f'<div class="inner">{p["body"]}</div>{foot}</div>')
    return f'''<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>{esc(title)}</title>
<style>
@font-face {{ font-family: "GOST Type A"; src: url(data:font/ttf;base64,{font}) format("truetype"); font-weight: 400; }}
@font-face {{ font-family: "GOST Signs"; src: local("Segoe UI"), local("Arial"); unicode-range: U+00B2-00B3, U+00B7, U+00D8, U+00F8, U+2300; }}
{CSS}</style></head><body>{"".join(out)}<script>{FIT_JS}</script></body></html>'''


def build_pages(imgs: Images, text_cases: bool = False) -> list[dict]:
    site = load(CONTENT / "site.json")
    projects = {p["slug"]: p for p in load(CONTENT / "projects.json")}
    order = ["datacentr", "nukus", "flat", "school"]
    shown = [projects[s] for s in order if s in projects]

    body: list[tuple[str, dict]] = []  # (раздел, страница)
    for slug in ("datacentr", "nukus"):
        p = projects[slug]
        boards = CONTENT / "sheets" / f"{slug}.json"
        if boards.exists() and not text_cases:
            body += [(slug, board_page(p, b, imgs)) for b in load(boards)]
            continue
        case = load(CONTENT / "cases" / f"{slug}.json")
        ink = p["palette"]["ink"]
        body.append((slug, opener(slug, p["title"], case, ink, imgs)))
        body += [(slug, x) for x in chapter_pages(slug, p["title"], case, ink, imgs)]
        if any(not c.get("did") for c in case["chapters"]):
            body.append((slug, finale_page(slug, p["title"], case, ink, imgs)))
    for slug in ("flat", "school"):
        p = projects[slug]
        sheets = load(CONTENT / "sheets" / f"{slug}.json")
        sheets = sheets if isinstance(sheets, list) else sheets.get("sheets", [])
        body += [(slug, x) for x in sheet_project_pages(p, sheets, imgs)]
    body.append(("resume", resume_page(site, imgs)))

    starts: dict[str, tuple[int, int]] = {}
    for n, (sec, _) in enumerate(body, 3):
        a, _b = starts.get(sec, (n, n))
        starts[sec] = (a, n)
    return [cover_page(site, shown, imgs), who_page(site, shown, starts, imgs)] + [x for _, x in body]


# ── печать ───────────────────────────────────────────────────────────────────

def find_chrome() -> str:
    if os.environ.get("CHROME"):
        return os.environ["CHROME"]
    base = Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright"
    # headless shell первым: полный chrome.exe из Playwright на этом ноутбуке падает (сервис сети и GPU)
    found = sorted(glob.glob(str(base / "chromium_headless_shell-*" / "chrome-headless-shell-win*" /
                                 "chrome-headless-shell.exe")), reverse=True)
    if found:
        return found[0]
    for p in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe"):
        if Path(p).exists():
            return p
    found = sorted(glob.glob(str(base / "chromium-*" / "chrome-win*" / "chrome.exe")), reverse=True)
    if found:
        return found[0]
    sys.exit("Нет Chromium: поставьте Playwright (npx playwright install chromium) или задайте CHROME")


def print_pdf(html_path: Path, pdf_path: Path, profile: Path):
    chrome = find_chrome()
    cmd = [chrome, "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
           f"--user-data-dir={profile.resolve()}", "--no-pdf-header-footer", "--run-all-compositor-stages-before-draw",
           "--virtual-time-budget=20000", f"--print-to-pdf={pdf_path.resolve()}", html_path.resolve().as_uri()]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=240)


def finish_pdf(pdf_path: Path, title: str) -> dict:
    import pymupdf
    doc = pymupdf.open(pdf_path)
    doc.set_metadata({"title": title, "author": "Умид Шамсиддинов", "subject": "Портфолио",
                      "keywords": "архитектор, рабочая документация, фасады, Revit, AutoCAD, интерьер",
                      "creator": "make-portfolio-pdf.py", "producer": "Chromium + PyMuPDF"})
    text = "".join(pg.get_text() for pg in doc)
    w, h = doc[0].rect.width / 72 * 25.4, doc[0].rect.height / 72 * 25.4
    n = doc.page_count
    tmp = pdf_path.with_suffix(".tmp.pdf")
    doc.save(tmp, garbage=3, deflate=True)
    doc.close()
    os.replace(tmp, pdf_path)
    return {"pages": n, "size_mm": (round(w), round(h)), "overflow": [l for l in text.splitlines() if "OVERFLOW" in l],
            "mb": pdf_path.stat().st_size / 1e6}


def previews(pdf_path: Path, folder: Path, pages: list[tuple[int, str]], width: int = 1800):
    import pymupdf
    folder.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(pdf_path)
    files = []
    for k, (pno, name) in enumerate(pages, 1):
        pg = doc[pno - 1]
        zoom = width / pg.rect.width
        pix = pg.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom))
        out = folder / f"{k:02d} {name}.jpg"
        Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(out, quality=88)
        files.append(out)
    return files


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("--date", default=dt.date.today().isoformat())
    ap.add_argument("--out", default=str(CV))
    ap.add_argument("--only", choices=list(VERSIONS))
    ap.add_argument("--previews", help="папка для превью страниц (JPEG) из полной версии")
    ap.add_argument("--keep", action="store_true", help="не удалять папку сборки (HTML и картинки)")
    ap.add_argument("--text-cases", action="store_true",
                    help="Datacentr и Nukus — текстовыми страницами (как до досок), а не досками А3")
    args = ap.parse_args()

    out = Path(args.out).resolve()
    work = out / "_portfolio-build"
    title = "Умид Шамсиддинов — портфолио"
    results = {}
    for name, v in VERSIONS.items():
        if args.only and name != args.only:
            continue
        vdir = work / name
        if vdir.exists():
            shutil.rmtree(vdir)
        imgs = Images(vdir / "img", v["dpi"], v["q"])
        imgs.board_k = v.get("board_k", SHEET_DPI_K)
        pages = build_pages(imgs, args.text_cases)
        html_path = vdir / "portfolio.html"
        html_path.write_text(build_html(pages, title), encoding="utf-8")
        pdf = out / f"{NAME_FILE}_{args.date}{v['suffix']}.pdf"
        print_pdf(html_path, pdf, work / "chrome-profile")
        info = finish_pdf(pdf, title)
        results[name] = (pdf, info)
        print(f"{name}: {pdf.name} — {info['pages']} стр., {info['size_mm'][0]}×{info['size_mm'][1]} мм, "
              f"{info['mb']:.1f} МБ" + (f"; ПЕРЕПОЛНЕНИЕ: {info['overflow']}" if info["overflow"] else ""))
    if args.previews and "full" in results:
        pdf = results["full"][0]
        n = results["full"][1]["pages"]
        shots = ([(1, "Обложка"), (2, "Кто я и содержание"), (3, "Datacentr — начало"), (4, "Datacentr — главы 1–2"),
                  (9, "Nukus towers — начало"), (n, "Резюме")] if args.text_cases else
                 [(1, "Обложка"), (2, "Кто я и содержание"), (3, "Datacentr — доска 01"), (8, "Datacentr — доска 06"),
                  (10, "Nukus towers — доска 01"), (n, "Резюме")])
        for f in previews(pdf, Path(args.previews), shots):
            print("  превью:", f)
    if not args.keep and work.exists():
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
