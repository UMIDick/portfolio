"""
3D-макет центра обработки данных (Datacentr) из экспорта Revit (IFC) → public/projects/datacentr/model.glb
(+ model.json, plate.png). Образец — make-tower-ifc.py; общие шаги (упрощение, рёбра, GLB, gltfpack,
plate.png) — из make-school-ifc.py.

Четыре IFC (в git не кладём, assets/revit files/datacentr/; как выгружены — «Макеты 3D/Отчёт.txt»):
  1. «DC_АР_подложка — здание …» — модель АР заказчика: стены, перекрытия, кровли, витражи, окна, колонны,
     балки, лестницы. Без дверей и ограждений (дали 8,6 млн граней), помещений, мебели, инженерии,
     подвесов потолков, проёмов BWO и вывесок. Выгружена отдельным документом: внутри фасадной модели
     она — связь, а связи экспортёр IFC через API не берёт. Координаты — общие (геодезия), переводятся
     во внутренние по SHARED (позиция проекта в Revit; связи в фасадной модели стоят «начало к началу»).
     1 154 тяжёлых проёма (гильзы в плинтусах) снимает light_ifc — кэш .model-debug/datacentr-ar-light.ifc.
  2. «… двери, грубо …» — двери АР в грубой детализации; каждая дверь → коробка по габаритам (doors).
  3. «DC_КЖ …» — модель КЖ: стены, перекрытия, бетонные колонны (в АР только чистовые полы и перегородки).
     Стальные стойки (подсистема фасада, рамы на кровле) и сейсмоизоляторы выбрасываются.
  4. «DC_Фасад_АКП …» — наша модель, вид «Портфолио — общий вид с юго-запада»: 8 704 кассеты
     (обобщённые модели → IfcBuildingElementProxy), внутренние координаты.
Кассеты упрощены (решение владельца 4а — «кассеты крупно, без перфорации»): в IFC они дают 5 млн
треугольников (у перфорированных — тысячи отверстий):
  - плоская кассета → один четырёхугольник лицевой стороны + его контур в рёбрах: сетка швов фасада
    читается, 2 треугольника вместо 60–17 000; цвет — W (белая) или G (серая) по стилю IFC;
  - угловая (габарит толще FLAT_MAX) — своя геометрия, склейка сеткой CORNER_GRID;
  - «Перфорация …» (тёмные диски отверстий по DWG) — выброшены.
Жалюзийные панели витражей АР (Curtain Panel Louver, 200 тыс. треугольников ламелей) — так же, одним
тёмным четырёхугольником на панель. Вывеска заказчика на фасаде (в АР — стены «datavolt logo …»)
выброшена.
Совмещение с иконкой (типовой 3-й этаж, машинный зал): масштаб, поворот на 0/90/180/270° и сдвиг
подбираются корреляцией среза стен с толстыми линиями иконки. Ноль по высоте — FORMED ROAD LEVEL
(земля, 0.0 внутренних = 480.8 общих): всё ниже (подвал, фундамент) прячет карточка.

Запуск: python scripts/make-datacentr-ifc.py   (нужны ifcopenshell, numpy, opencv-python-headless, shapely)
Пути — DC_AR_IFC, DC_DOORS_IFC, DC_S_IFC, DC_FACADE_IFC или самые новые файлы по маскам в SOURCES.
Контроль совмещения — .model-debug/datacentr-ifc.png (3-й этаж) и datacentr-ifc-ground.png (1-й).
"""

import glob
import importlib.util
import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SLUG = "datacentr"
OUT_DIR = ROOT / "public" / "projects" / SLUG
DEBUG_DIR = ROOT / ".model-debug"
SRC_DIR = ROOT.parent / "assets" / "revit files" / "datacentr"
# Цвета карточки — как у башни (ответ владельца 9: «Datacentr в цветах башни»); те же, что palette
# у datacentr в content/projects.json (поменять — в обоих местах).
PALETTE = {"bg": "#1e2a3e", "ink": "#7d95bf"}


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ifc = load("make_school_ifc", "make-school-ifc.py")
mm = load("make_models", "make-models.py")

# Отметки, м: земля (FORMED ROAD LEVEL), пол 1-го этажа (GROUND LEVEL), 3-й этаж (THIRD FLOOR LEVEL)
GROUND = 0.0
FLOOR0 = 1.2
FLOOR3 = 21.05
# Срез для «печати» и plate.png — 1-й этаж; для совмещения — типовой 3-й этаж (он на иконке)
SCAN_Y = 1.2
REG_Z = FLOOR3 + 1.2
# Масштаб иконки, px на метр — диапазон поиска
SCALES = np.arange(10, 20, 0.1)
GRID = 0.01
# Лестницы — внутри ядер, видны только во время «печати»: склейка крупнее, без рёбер
GRID_SMALL = {"IfcWindow": 0.03, "IfcMember": 0.02, "IfcStairFlight": 0.05, "IfcStair": 0.05}
MIN_PIECE = {"IfcWindow": 0.12, "IfcMember": 0.1}
EDGE_ANGLE = 30
EDGE_MATS = {"wall", "panel", "slab"}
# Рёбра короче этого (м) не рисуем: торцы стен по толщине и откосы дверей — с карточки их не видно,
# а у 3 000 перегородок АР это половина линий
EDGE_MIN = 0.25
# Лестницы: треугольники мельче этого (м²) — профиль проступей, 80 % треугольников, — выбрасываются
STAIR_MIN_AREA = 0.004
SKIP = {"IfcOpeningElement", "IfcSpace", "IfcAnnotation", "IfcGrid", "IfcSite", "IfcBuilding", "IfcBuildingStorey",
        "IfcFurnishingElement", "IfcFlowTerminal", "IfcDistributionElement"}
WALLS = ("IfcWall", "IfcWallStandardCase")

# Кассеты: тоньше этого (м) — плоская (лицо + отгибы ~35 мм), толще — угловая
FLAT_MAX = 0.1
CORNER_GRID = 0.01
# Светлее этого (средняя яркость стиля) — кассета W, темнее — G; темнее DARK — «Перфорация» (выбрасываем)
WHITE_LUM = 0.8
DARK_LUM = 0.25
MAT_W = "white"
MAT_G = "metal"
MAT_LOUVRE = "dark"

# Версия разбора IFC (classify, building, doors, cassettes): поменять — и кэш .model-debug/datacentr-parts.pkl
# пересоберётся
PARTS_VERSION = 2  # 2 — коробки дверей гранями наружу
# Источники: (маска файла, переменная окружения)
SOURCES = {
    "ar": ("*АР*здание*.ifc", "DC_AR_IFC"),
    "doors": ("*АР*двери*.ifc", "DC_DOORS_IFC"),
    "s": ("*КЖ*.ifc", "DC_S_IFC"),
    "facade": ("*Фасад*.ifc", "DC_FACADE_IFC"),
}
# Позиция проекта АР и КЖ в Revit (Управление → Положение): общие = поворот(ANGLE) · внутренние + сдвиг, м
SHARED = (28067.134806, 78109.353765, 480.8)
SHARED_ANGLE = np.radians(-128.245)
# АР: отделка и мелочь, которых снаружи не видно (плинтусы, штукатурка, облицовка стен изнутри, чистовые
# полы поверх плит КЖ), и вывеска заказчика — по названию типа (без учёта регистра)
AR_DROP = ("datavolt", "logo", "skirting", "plaster", "dado", "wallpaper", "laminate", "acoustic fabric", "ply",
           "back glass", "niche", "ledge", "engineered marble", "cove", "a_skirting")
# КЖ: слои поверх плит (совпадали бы с ними), стальные стойки и изоляторы
S_DROP = ("insulation", "screed", "grounting", "pcc", "raft", "hss", "l angle", "chs", "circular hollow", "isolator")


def newest(pattern, env):
    if os.environ.get(env):
        return Path(os.environ[env])
    files = sorted(glob.glob(str(SRC_DIR / pattern)), key=os.path.getmtime)
    return Path(files[-1]) if files else None


def light_ifc(src):
    """Копия IFC без тяжёлых проёмов (кэш в .model-debug). В модели АР 1 154 проёма — B-rep по 2 300 граней
    (гильзы инженерии в плинтусах «Epoxy Cove Skirting» и стенах из блоков): 2,7 млн граней из 2,8,
    532 МБ файла и булевы операции на десятки минут. Проём выбрасывается вместе с геометрией и связью
    IfcRelVoidsElement — стена остаётся целой (это внутренние стены, снаружи не видно). Точки, на которые
    ссылается что-то ещё, остаются. Исходный файл не меняется."""
    import re

    dst = DEBUG_DIR / f"{SLUG}-ar-light.ifc"
    if dst.exists() and dst.stat().st_mtime > src.stat().st_mtime:
        return dst
    print(f"datacentr: облегчаю IFC АР ({round(src.stat().st_size / 2 ** 20)} МБ) — один раз, кэш {dst.name}")
    line_rx = re.compile(rb"^#(\d+)=\s*([A-Z0-9]+)\(")
    ref_rx = re.compile(rb"#(\d+)")
    one = {b"IFCFACETEDBREP", b"IFCFACE", b"IFCFACEOUTERBOUND", b"IFCFACEBOUND"}  # → первая ссылка
    many = {b"IFCOPENINGELEMENT", b"IFCPRODUCTDEFINITIONSHAPE", b"IFCSHAPEREPRESENTATION", b"IFCCLOSEDSHELL", b"IFCPOLYLOOP"}
    first, refs, kind, voids = {}, {}, {}, []
    with open(src, "rb") as f:
        for line in f:
            m = line_rx.match(line)
            if not m:
                continue
            i, k = int(m.group(1)), m.group(2)
            if k in one:
                first[i] = int(ref_rx.search(line, m.end()).group(1))
                kind[i] = k
            elif k in many:
                refs[i] = [int(x) for x in ref_rx.findall(line, m.end())]
                kind[i] = k
            elif k == b"IFCRELVOIDSELEMENT":
                voids.append((i, int(ref_rx.findall(line, m.end())[-1])))
    drop = set()
    for oid, r in refs.items():
        if kind[oid] != b"IFCOPENINGELEMENT":
            continue
        chain = [x for x in r if kind.get(x) == b"IFCPRODUCTDEFINITIONSHAPE"]
        reps = [x for p in chain for x in refs[p] if kind.get(x) == b"IFCSHAPEREPRESENTATION"]
        items = [x for rp in reps for x in refs[rp] if kind.get(x) == b"IFCFACETEDBREP"]
        shells = [first[b] for b in items]
        faces = [x for s in shells for x in refs.get(s, [])]
        if len(faces) <= 60:
            continue
        bounds = [first[x] for x in faces if x in first]
        loops = [first[x] for x in bounds if x in first]
        drop.update([oid, *chain, *reps, *items, *shells, *faces, *bounds, *loops])
    drop.update(i for i, o in voids if o in drop)
    pts = {p for lp in drop if kind.get(lp) == b"IFCPOLYLOOP" for p in refs[lp]}
    del first, refs, kind
    # Точки, на которые ссылается что-то из оставшегося, не трогаем
    with open(src, "rb") as f:
        for line in f:
            m = line_rx.match(line)
            if m and int(m.group(1)) not in drop and m.group(2) != b"IFCCARTESIANPOINT":
                for x in ref_rx.findall(line, m.end()):
                    pts.discard(int(x))
    drop |= pts
    DEBUG_DIR.mkdir(exist_ok=True)
    with open(src, "rb") as f, open(dst, "wb") as out:
        for line in f:
            m = line_rx.match(line)
            if not (m and int(m.group(1)) in drop):
                out.write(line)
    print(f"datacentr: IFC АР {round(src.stat().st_size / 2 ** 20)} → {round(dst.stat().st_size / 2 ** 20)} МБ")
    return dst


def to_internal(v):
    """Общие координаты (IFC АР и КЖ) → внутренние (как у фасадной модели)."""
    c, si = np.cos(SHARED_ANGLE), np.sin(SHARED_ANGLE)
    dx, dy = v[:, 0] - SHARED[0], v[:, 1] - SHARED[1]
    return np.stack([c * dx + si * dy, -si * dx + c * dy, v[:, 2] - SHARED[2]], axis=1)


def classify(src, cls, name, rgb, transp):
    """Материал ProjectModel для элемента; None — выбросить; MAT_LOUVRE — жалюзи (четырёхугольником)."""
    low = name.lower()
    if src == "s":
        if any(w in low for w in S_DROP):
            return None
        if cls in ("IfcSlab", "IfcRoof"):
            return "slab"
        return "wall"  # бетонные стены и колонны
    if any(w in low for w in AR_DROP) or cls == "IfcBuildingElementProxy":
        return None
    if "лестниц" in low or cls in ("IfcStair", "IfcStairFlight"):
        return "stair"
    if cls in ("IfcSlab", "IfcRoof"):
        # чистовые полы АР лежат на плитах КЖ — берём только стеклянные
        return "glass" if "glass" in low else None
    if cls == "IfcPlate":
        if "louver" in low:
            return MAT_LOUVRE
        if any(w in low for w in ("glaz", "glass", "polycarbonate")):
            return "glass"
        return "panel"
    if cls == "IfcMember":
        return "frame"
    if cls in ("IfcColumn", "IfcBeam"):
        return "metal"  # в АР только стальные трубы
    if cls in WALLS:
        return "wall"
    return ifc.bucket(cls, rgb, transp)


def iterate(path):
    """(элемент, класс, вершины, треугольники, номера материалов, материалы) по всем элементам IFC."""
    import ifcopenshell
    import ifcopenshell.geom

    f = ifcopenshell.open(str(path))
    settings = ifcopenshell.geom.settings()
    settings.set("use-world-coords", True)
    it = ifcopenshell.geom.iterator(settings, f, os.cpu_count() or 4)
    if not it.initialize():
        raise SystemExit(f"IFC: нет геометрии — {path}")
    while True:
        shape = it.get()
        el = f.by_id(shape.id)
        g = shape.geometry
        v = np.asarray(g.verts, dtype=np.float64).reshape(-1, 3)
        tri = np.asarray(g.faces, dtype=np.int64).reshape(-1, 3)
        yield el, el.is_a(), v, tri, np.asarray(g.material_ids, dtype=np.int64), g.materials
        if not it.next():
            break


def building(path, src):
    """Здание из IFC АР или КЖ: ([(класс, материал, вершины, треугольники)], жалюзи [(вершины, треугольники)])."""
    parts, louvres = [], []
    for el, cls, v, tri, mids, mats in iterate(path):
        if cls in SKIP or not len(v):
            continue
        v = to_internal(v)
        if v[:, 2].max() <= GROUND + 0.001:
            continue
        name = getattr(el, "ObjectType", None) or el.Name or ""
        for mi, m in enumerate(mats):
            sel = tri[mids == mi]
            if not len(sel):
                continue
            rgb = tuple(m.diffuse.components) if m.diffuse else (0.8, 0.8, 0.8)
            transp = m.transparency if m.transparency == m.transparency else 0.0
            mat = classify(src, cls, name, rgb, transp or 0.0)
            if mat == MAT_LOUVRE:
                louvres.append((v, sel))
            elif mat:
                parts.append((cls, mat, v, sel))
    return parts, louvres


def obb(v):
    """Оси габарита плоского элемента: нормаль n (наименьший разброс), a — вертикаль в плоскости
    (у горизонтальных — проекция X), b = n × a; и проекции вершин на них."""
    c = v.mean(0)
    x = v - c
    _, u = np.linalg.eigh(x.T @ x)
    n = u[:, 0]
    ref = np.array([0.0, 0.0, 1.0]) if abs(n[2]) < 0.7 else np.array([1.0, 0.0, 0.0])
    a = ref - n * (ref @ n)
    a /= np.linalg.norm(a)
    b = np.cross(n, a)
    return c, n, a, b, x @ a, x @ b, x @ n


def quad(c, n, a, b, pa, pb, d, out):
    """Четырёхугольник в плоскости c + n·d по габариту pa × pb, обход — лицом в сторону out."""
    q = np.array([c + n * d + a * sa + b * sb for sa, sb in
                  ((pa.min(), pb.min()), (pa.max(), pb.min()), (pa.max(), pb.max()), (pa.min(), pb.max()))])
    if np.cross(q[1] - q[0], q[2] - q[0]) @ out < 0:
        q = q[::-1]
    return q


def doors(path):
    """Двери (грубая детализация) → коробки по габаритам: (вершины, треугольники)."""
    # Углы: a быстрее всего, потом b, потом n; у obb тройка a, b, n правая — при таком обходе грани
    # смотрят наружу (раньше обход был обратный: грани внутрь, тени от дверей неверные), как BOX у Nukus
    box = np.array([[0, 3, 1], [0, 2, 3], [4, 7, 6], [4, 5, 7], [0, 5, 4], [0, 1, 5],
                    [2, 7, 3], [2, 6, 7], [0, 6, 2], [0, 4, 6], [1, 7, 5], [1, 3, 7]])
    vs, ts = [], []
    for el, cls, v, tri, *_ in iterate(path):
        if cls != "IfcDoor" or not len(v):
            continue
        v = to_internal(v)
        if v[:, 2].max() <= GROUND + 0.001:
            continue
        c, n, a, b, pa, pb, pn = obb(v)
        corners = [c + a * sa + b * sb + n * sn for sn in (pn.min(), pn.max()) for sb in (pb.min(), pb.max())
                   for sa in (pa.min(), pa.max())]
        ts.append(box + 8 * len(vs))
        vs.append(np.array(corners))
    return np.concatenate(vs), np.concatenate(ts)


def louvre_quads(louvres, center):
    """Жалюзийные панели → четырёхугольники по наружной плоскости габарита (лицом от центра здания)."""
    qs = []
    for v, tri in louvres:
        used = np.unique(tri)
        c, n, a, b, pa, pb, pn = obb(v[used])
        out = n if (c[:2] - center) @ n[:2] >= 0 else -n
        qs.append(quad(c, n, a, b, pa, pb, pn.max() if out @ n > 0 else pn.min(), out))
    return qs


def flat_cassette(v, tri):
    """Плоская кассета → (4 угла лицевой стороны по обходу наружу, толщина габарита)."""
    c, n, a, b, pa, pb, pn = obb(v)
    # Лицо — сторона, где больше площади граней, параллельных плоскости (лист 4 мм), а не торцы отгибов
    p = v[tri] - c
    nn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    area = np.linalg.norm(nn, axis=1)
    par = np.abs(nn @ n) > 0.9 * np.maximum(area, 1e-12)
    tn = (p @ n).mean(1)
    lo, hi = pn.min(), pn.max()
    side = 1.0 if area[par & (tn > hi - 0.008)].sum() >= area[par & (tn < lo + 0.008)].sum() else -1.0
    return quad(c, n, a, b, pa, pb, hi if side > 0 else lo, n * side), hi - lo


def quads_part(cls, mat, qs):
    """Список четырёхугольников → часть (класс, материал, вершины, треугольники)."""
    k = np.arange(len(qs))[:, None] * 4
    return (cls, mat, np.concatenate(qs), np.concatenate([k + [0, 1, 2], k + [0, 2, 3]]))


def outlines(qs):
    return np.stack([np.concatenate(qs), np.concatenate([np.roll(q, -1, axis=0) for q in qs])], axis=1)


def cassettes(path):
    """Кассеты фасада АКП: (части [(класс, материал, вершины, треугольники)], контуры лиц N×2×3, сводка)."""
    quads = {MAT_W: [], MAT_G: []}
    parts = []
    stat = {"flat": 0, "corner": 0, "perforation": 0, "tris_in": 0}
    for el, cls, v, tri, mids, mats in iterate(path):
        if not len(tri):
            continue
        stat["tris_in"] += len(tri)
        rgb = np.mean(mats[0].diffuse.components) if mats and mats[0].diffuse else 0.8
        if rgb < DARK_LUM:  # «Перфорация …» — диски отверстий
            stat["perforation"] += 1
            continue
        mat = MAT_W if rgb > WHITE_LUM else MAT_G
        used, t = np.unique(tri, return_inverse=True)
        v, t = v[used], t.reshape(-1, 3)
        q, depth = flat_cassette(v, t)
        if depth <= FLAT_MAX:
            quads[mat].append(q)
            stat["flat"] += 1
        else:
            parts.append(("Corner", mat, v, t))
            stat["corner"] += 1
    parts += [quads_part("Quad", mat, qs) for mat, qs in quads.items() if qs]
    return parts, outlines(quads[MAT_W] + quads[MAT_G]), stat


def register(walls):
    """Масштаб (доля карточки на метр), поворот плана, сдвиг и оценка: срез стен ↔ толстые линии иконки.
    Возвращает (k, rot, ox, oz, score, icon): карточка = rot(x, -y) * k + (ox, oz).
    Срез рисуется один раз в RASTER px/м (только горизонтальные грани — они и дают план стены),
    дальше для каждого масштаба маска уменьшается: тысячи стен × сотни проб иначе шли бы минутами."""
    img = cv2.imread(str(ROOT / f"public/icons/{SLUG}-dark.png"), cv2.IMREAD_UNCHANGED)
    thick, _ = mm.split_lines(mm.ink_mask(img, mm.hex_to_bgr(PALETTE["ink"]), mm.hex_to_bgr(PALETTE["bg"])), 7)
    tmpl = cv2.GaussianBlur(thick.astype(np.float32), (0, 0), 2)
    n = np.cross(walls[:, 1] - walls[:, 0], walls[:, 2] - walls[:, 0])
    flat = walls[np.abs(n[:, 2]) > 0.5 * np.linalg.norm(n, axis=1)]
    RASTER = 40
    best = None
    for rot in range(4):
        t2 = plan_rot(flat[:, :, :2], rot)
        lo = t2.reshape(-1, 2).min(0)
        big = np.zeros((int((t2[..., 1].max() - lo[1]) * RASTER) + 3, int((t2[..., 0].max() - lo[0]) * RASTER) + 3), np.uint8)
        for tr in np.int32(np.round((t2 - lo) * RASTER)):
            cv2.fillConvexPoly(big, tr, 255)
        for s in SCALES:
            size = (max(1, round(big.shape[1] * s / RASTER)), max(1, round(big.shape[0] * s / RASTER)))
            if size[1] >= tmpl.shape[0] or size[0] >= tmpl.shape[1]:
                break
            a = cv2.resize(big, size, interpolation=cv2.INTER_AREA)
            r = cv2.matchTemplate(tmpl, cv2.GaussianBlur(a.astype(np.float32), (0, 0), 2), cv2.TM_CCORR_NORMED)
            _, score, _, loc = cv2.minMaxLoc(r)
            if best is None or score > best[0]:
                best = (score, s, loc, rot, lo)
    score, s, (px, py), rot, lo = best
    size = img.shape[1]
    return s / size, rot, (px - lo[0] * s) / size - 0.5, (py - lo[1] * s) / size - 0.5, score, img


def plan_rot(p, rot):
    """IFC (x, y) → план картинки (x вправо, z вниз), повёрнутый на rot × 90°."""
    x, z = p[..., 0], -p[..., 1]
    for _ in range(rot):
        x, z = -z, x
    return np.stack([x, z], axis=-1)


def wall_cut(parts, z):
    """Треугольники стен (и колонн), пересекающие отметку z."""
    out = []
    for cls, _, v, tri in parts:
        if cls in WALLS or cls == "IfcColumn":
            t = v[tri]
            hit = (t[:, :, 2].min(1) <= z) & (t[:, :, 2].max(1) >= z)
            if hit.any():
                out.append(t)
    return np.concatenate(out)


def merge_collinear(segs, tol=1e-4, cos_min=0.9999):
    """Отрезки рёбер, идущие друг за другом по одной прямой (стык треугольников посреди ребра стены),
    → один отрезок: картинка та же, линий в разы меньше. segs — N×2×3, возвращает M×2×3."""
    pts = segs.reshape(-1, 3)
    _, first, inv = np.unique(np.round(pts / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    node = pts[first]
    e = inv.reshape(-1, 2)
    e = e[e[:, 0] != e[:, 1]]
    e = np.unique(np.sort(e, axis=1), axis=0)
    adj = [[] for _ in range(len(node))]
    for i, (a, b) in enumerate(e):
        adj[a].append(i)
        adj[b].append(i)
    unit = node[e[:, 1]] - node[e[:, 0]]
    unit /= np.linalg.norm(unit, axis=1)[:, None]

    def through(v, i):
        """Следующий отрезок через узел v, если цепочка там продолжается по прямой."""
        if len(adj[v]) != 2:
            return None
        j = adj[v][0] if adj[v][1] == i else adj[v][1]
        return j if abs(unit[i] @ unit[j]) >= cos_min else None

    seen = np.zeros(len(e), bool)
    out = []
    for i in range(len(e)):
        if seen[i]:
            continue
        seen[i] = True
        ends = []
        for v in e[i]:  # тянем в обе стороны
            cur, at = i, v
            while True:
                j = through(at, cur)
                if j is None or seen[j]:
                    break
                seen[j] = True
                at = e[j][1] if e[j][0] == at else e[j][0]
                cur = j
            ends.append(at)
        out.append((node[ends[0]], node[ends[1]]))
    return np.array(out)


def remove_coincident(pieces, skip=(), ang=20, tol=0.015):
    """Как remove_coincident из make-school-ifc.py (совпадающие грани разных элементов: меньший уступает
    большему), но через пространственный индекс: у школы и башни сотни стен, здесь тысячи — объединение
    многоугольников в цикле по владельцам шло 17 минут. Грань выбрасывается, если её центр лежит в
    треугольнике элемента большей площади в той же плоскости."""
    import shapely

    rows = []
    for pi, (mat, v, tri) in enumerate(pieces):
        if mat in skip or not len(tri):
            continue
        p = v[tri]
        n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        a = np.linalg.norm(n, axis=1)
        ok = a > 1e-10
        rows.append((pi, np.nonzero(ok)[0], n[ok] / a[ok, None], p[ok]))
    if not rows:
        return [t for _, _, t in pieces], 0
    part = np.concatenate([np.full(len(i), pi) for pi, i, _, _ in rows])
    tid = np.concatenate([i for _, i, _, _ in rows])
    nrm = np.concatenate([n for *_, n, _ in rows])
    P = np.concatenate([p for *_, p in rows])
    d = np.einsum("ij,ij->i", nrm, P[:, 0])
    area = np.zeros(len(pieces))
    np.add.at(area, part, np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2)
    rank = np.empty(len(pieces), np.int64)
    rank[np.argsort(-area, kind="stable")] = np.arange(len(pieces))
    drop = np.zeros(len(part), bool)
    qn = np.round(nrm * ang).astype(np.int64)
    for shift in (0.0, 0.5):
        key = np.column_stack([qn, np.floor(d / tol + shift).astype(np.int64)])
        _, g = np.unique(key, axis=0, return_inverse=True)
        g = g.ravel()
        order = np.argsort(g, kind="stable")
        bounds = np.flatnonzero(np.diff(g[order])) + 1
        for grp in np.split(order, bounds):
            if len(grp) < 2 or (part[grp] == part[grp[0]]).all():
                continue
            sel = grp[~drop[grp]]
            if len(sel) < 2:
                continue
            keep2 = [i for i in range(3) if i != np.argmax(np.abs(nrm[sel[0]]))]
            t2 = P[sel][:, :, keep2]
            c = t2.mean(1)
            ci, pj = shapely.STRtree(shapely.polygons(t2)).query(shapely.points(c[:, 0], c[:, 1]), predicate="within")
            r = rank[part[sel]]
            hit = r[pj] < r[ci]
            drop[sel[np.unique(ci[hit])]] = True
    out = [t for _, _, t in pieces]
    for pi in set(part[drop].tolist()):
        m = drop & (part == pi)
        out[pi] = np.delete(pieces[pi][2], tid[m], axis=0)
    return out, int(drop.sum())


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    import time
    t0 = time.time()
    step = lambda what: print(f"  {time.time() - t0:6.0f} с — {what}")
    paths = {key: newest(*SOURCES[key]) for key in SOURCES}
    for key, p in paths.items():
        if not p or not p.exists():
            print(f"datacentr (IFC): файл не найден — {key}: {p}; макет не обновлён")
            return
    # Разбор четырёх IFC — минуты; результат кэшируется, пока не сменится файл или PARTS_VERSION
    import pickle

    cache = DEBUG_DIR / f"{SLUG}-parts.pkl"
    stamp = [(str(p), p.stat().st_mtime) for p in paths.values()] + [PARTS_VERSION]
    data = pickle.loads(cache.read_bytes()) if cache.exists() else None
    if not data or data[0] != stamp:
        ar_parts, louvres = building(light_ifc(paths["ar"]), "ar")
        s_parts, _ = building(paths["s"], "s")
        dv, dt = doors(paths["doors"])
        cparts, outline_segs, cstat = cassettes(paths["facade"])
        DEBUG_DIR.mkdir(exist_ok=True)
        cache.write_bytes(pickle.dumps((stamp, (ar_parts, louvres, s_parts, dv, dt, cparts, outline_segs, cstat))))
    else:
        ar_parts, louvres, s_parts, dv, dt, cparts, outline_segs, cstat = data[1]
    print(f"datacentr: кассет плоских {cstat['flat']}, угловых {cstat['corner']}, перфораций выброшено "
          f"{cstat['perforation']}; треугольников кассет в IFC {round(cstat['tris_in'] / 1000)} тыс.; "
          f"дверей {len(dt) // 12}, жалюзийных панелей {len(louvres)}")
    # Жалюзи — четырёхугольниками, лицом от центра здания (центр — по кассетам)
    cv = np.concatenate([v for _, _, v, _ in cparts])
    center = (cv[:, :2].min(0) + cv[:, :2].max(0)) / 2
    lq = louvre_quads(louvres, center)
    cparts.append(quads_part("Quad", MAT_LOUVRE, lq))
    outline_segs = np.concatenate([outline_segs, outlines(lq)])
    parts = ar_parts + s_parts + [("IfcDoor", "frame", dv, dt)]
    step("IFC прочитаны")

    # ── Совмещение: срез стен типового этажа с иконкой ──
    k, rot, ox, oz, score, icon = register(wall_cut(parts, REG_Z))
    ground = wall_cut(parts, FLOOR0 + SCAN_Y)
    step(f"совмещение: поворот {rot * 90}°, совпадение {score:.2f}")

    # IFC (x, y, z) → карточка (x, высота, z)
    def to_card(p):
        q = plan_rot(p[..., :2], rot)
        return np.stack([q[..., 0] * k + ox, (p[..., 2] - GROUND) * k, q[..., 1] * k + oz], axis=-1)

    # Всё на уровне земли и ниже прячет карточка (подвал, фундамент)
    parts = [
        (cls, mat, v, tri[keep])
        for cls, mat, v, tri in parts + cparts
        for keep in [v[tri][:, :, 2].max(1) > GROUND + 0.001]
        if keep.any()
    ]

    # Совпадающие грани разных элементов мерцали бы (торцы плит в плоскости фасада и т.п.); кассеты не трогаем
    solid = [i for i, (c, *_) in enumerate(parts) if c not in ("Quad", "Corner")]
    tris, n_co = remove_coincident([(parts[i][1], parts[i][2], parts[i][3]) for i in solid], skip=("glass",))
    for i, t in zip(solid, tris):
        c, m, v, _ = parts[i]
        parts[i] = (c, m, v, t)
    parts = [p for p in parts if len(p[3])]
    step(f"совпадающих граней убрано {n_co}")

    # ── Корзины ──
    buckets = {}
    quads = []
    for cls, mat, v, tri in parts:
        if cls == "Quad":
            quads.append((mat, v, tri))
            continue
        if cls in MIN_PIECE:
            tri = ifc.drop_small_pieces(v, tri, MIN_PIECE[cls])
        if mat == "stair":
            p = v[tri]
            tri = tri[np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2 >= STAIR_MIN_AREA]
        if not len(tri):
            continue
        used, t = np.unique(tri, return_inverse=True)
        grid = CORNER_GRID if cls == "Corner" else GRID_SMALL.get(cls, GRID)
        buckets.setdefault(mat, {}).setdefault(grid, []).append((v[used], t.reshape(-1, 3), cls))
    meshes, edge_segs = [], [outline_segs]
    edge_stat = {"контуры кассет и жалюзи": len(outline_segs)}
    tris_in = tris_out = 0
    for mat in sorted(set(buckets) | {m for m, *_ in quads}):
        vs, ts, off = [], [], 0
        for grid, group in buckets.get(mat, {}).items():
            gv = np.concatenate([v for v, *_ in group])
            gt = np.concatenate([t + o for (_, t, _), o in zip(group, np.cumsum([0] + [len(v) for v, *_ in group[:-1]]))])
            tris_in += len(gt)
            gv, gt = ifc.simplify(gv, gt, grid)
            if mat in EDGE_MATS or any(c == "Corner" for *_, c in group):
                e = gv[ifc.feature_edges(gv, gt, EDGE_ANGLE)]
                e = e[np.linalg.norm(e[:, 0] - e[:, 1], axis=1) >= EDGE_MIN]
                edge_segs.append(e)
                edge_stat[f"{mat}/{grid}"] = len(e)
            vs.append(gv)
            ts.append(gt + off)
            off += len(gv)
        for qm, qv, qt in quads:  # лица кассет — без склейки: иначе соседние сливаются и швы пропадают
            if qm == mat:
                tris_in += len(qt)
                vs.append(qv)
                ts.append(qt + off)
                off += len(qv)
        v, t = np.concatenate(vs), np.concatenate(ts)
        tris_out += len(t)
        meshes.append((mat, 4, to_card(v), t))
    segs = np.concatenate(edge_segs)
    n_raw = len(segs)
    segs = merge_collinear(segs)
    print(f"  рёбра: {round(n_raw / 1000)} → {round(len(segs) / 1000)} тыс. после склейки по прямой")
    ev = segs.reshape(-1, 3)
    meshes.append(("edges", 1, to_card(ev), np.arange(len(ev)).reshape(-1, 2)))

    glb = ifc.write_glb(meshes)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    DEBUG_DIR.mkdir(exist_ok=True)
    raw = DEBUG_DIR / f"{SLUG}-ifc-raw.glb"
    raw.write_bytes(glb)
    packed = ifc.pack(raw, OUT_DIR / "model.glb")
    step("GLB записан")
    print("  рёбра:", ", ".join(f"{k} {round(n / 1000)} тыс." for k, n in edge_stat.items()))
    print("  треугольники:", ", ".join(f"{m} {round(len(t) / 1000, 1)} тыс." for m, _, _, t in meshes if m != "edges"))

    # ── Метаданные: контур здания (вписывание камеры) и срез стен 1-го этажа («печать») ──
    SC = 50 / k  # px на единицу карточки — 50 px на метр, как у школы
    card_xz = lambda t: to_card(t)[..., [0, 2]]
    solid_cls = WALLS + ("IfcSlab", "IfcColumn", "IfcPlate", "IfcMember", "Quad", "Corner")
    allc = np.concatenate([card_xz(v[t]) for cls, _, v, t in parts if cls in solid_cls])
    lo = allc.reshape(-1, 2).min(0) - 0.01
    hi = allc.reshape(-1, 2).max(0) + 0.01
    size = (int((hi[1] - lo[1]) * SC) + 1, int((hi[0] - lo[0]) * SC) + 1)
    to_px = lambda p: (p - lo) * SC

    def rings(mask, eps, mode):
        cs, _ = cv2.findContours(mask, mode, cv2.CHAIN_APPROX_SIMPLE)
        out = []
        for cnt in cs:
            if cv2.contourArea(cnt) < 4:
                continue
            a = cv2.approxPolyDP(cnt, eps, True).reshape(-1, 2).astype(np.float64)
            if len(a) >= 3:
                out.append([[round(float(x), 5), round(float(z), 5)] for x, z in a / SC + lo])
        return out

    foot = ifc.raster(allc, to_px, size)
    foot = cv2.morphologyEx(foot, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    outline = rings(foot, 6, cv2.RETR_EXTERNAL)
    outline.sort(key=len, reverse=True)
    wall_mask = ifc.raster(card_xz(ground), to_px, size)
    scan = rings(wall_mask, 1.5, cv2.RETR_CCOMP)

    card = np.concatenate([to_card(v[t]).reshape(-1, 3) for *_, v, t in parts])
    ifc.write_plate(card_xz(ground), OUT_DIR / "plate.png", slug=SLUG, palette=PALETTE)
    meta = {
        "format": 2,
        "model": "model.glb",
        "height": round(float(card[:, 1].max()), 5),
        "bounds": [
            [round(float(card[:, 0].min()), 5), round(float(card[:, 2].min()), 5)],
            [round(float(card[:, 0].max()), 5), round(float(card[:, 2].max()), 5)],
        ],
        "base": 0.0,
        "outline": outline[:1],
        "scan": scan,
        "buildMs": 4200,
        "source": " + ".join(p.name for p in paths.values()),
    }
    (OUT_DIR / "model.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # ── Контроль: срез стен 3-го этажа (красный) и 1-го (зелёный) поверх иконки ──
    n = icon.shape[1]
    for cut, col, name in ((wall_cut(parts, REG_Z), (0, 0, 150), "ifc"), (ground, (0, 140, 0), "ifc-ground")):
        dbg = icon[:, :, :3].copy()
        over = np.zeros(dbg.shape[:2], np.uint8)
        for tr in np.int32(np.round((card_xz(cut) + 0.5) * n)):
            cv2.fillConvexPoly(over, tr, 255)
        dbg[over > 0] = (0.4 * dbg[over > 0] + col).astype(np.uint8)
        cv2.imwrite(str(DEBUG_DIR / f"{SLUG}-{name}.png"), dbg)

    kb = lambda b: f"{round(b / 1024)} КБ"
    print(
        f"datacentr (IFC): {len(parts)} частей, масштаб {k * n:.2f} px/м, поворот {rot * 90}°, совпадение {score:.2f}; "
        f"{round(tris_in / 1000)} → {round(tris_out / 1000)} тыс. треугольников, "
        f"{round(len(segs) / 1000)} тыс. рёбер, model.glb {kb(len(glb))} → {kb(packed)}, высота {meta['height']}; "
        f"материалы: {', '.join(m for m, *_ in meshes)}"
    )


if __name__ == "__main__":
    main()
