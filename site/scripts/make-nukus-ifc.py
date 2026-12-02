"""
3D-макет жилого комплекса Nukus towers (25 этажей, облицовка металлокассетами) → public/projects/nukus/model.glb
(+ model.json, plate.png). Образец — make-tower-ifc.py и make-datacentr-ifc.py; общие шаги (упрощение, рёбра,
GLB, gltfpack, plate.png) — из make-school-ifc.py, совмещение с иконкой, склейка рёбер и совпадающие грани —
из make-datacentr-ifc.py.

Источники (в git не кладём, assets/revit files/nukus/; как выгружены — «Макеты 3D/Nukus/Отчёт.txt»):
  1. «Nukus — здание (…).ifc» — рабочая модель 26.11 без облицовки и подсистемы: стены (без утеплителя),
     плиты, окна, балконные двери и блоки, колонны, стеклянные ограждения балконов (витражи) с алюминиевыми
     профилями и поручнями (в Revit — DirectShape, в IFC — IfcBuildingElementProxy).
  2. «Nukus — облицовка, лицевые грани (…).bin» — облицовка из той же модели: металлокассеты, угловые
     кассеты, откосы, отливы (10 236 шт.). Только ЛИЦЕВЫЕ грани: в семействах кассет изнанка листа —
     материал «no_casete», лицо — «Кассеты белые / чёрные». Экспортёр IFC у половины семейств сливает
     грани в один материал (кассета целиком «no_casete», без цвета и без лица), поэтому облицовка выгружена
     прямо из Revit (execute_code: Face.Triangulate по граням не «no_casete»). Формат NKF1 — read_cladding.
     Заклёпки, кронштейны, анкеры и профили подсистемы (≈200 тыс. элементов) — за кассетами, не выгружены.
Кассеты упрощены: у каждой кассеты для каждого направления граней берётся самая большая плоскость (лицо,
отгибы) и заменяется прямоугольником по габариту — дуги гибов, кромки листа 1 мм и подгибы за лицом
уходят (563 тыс. треугольников → ≈85 тыс.); контур лица — в рёбрах (сетка швов фасада).
Совмещение с иконкой (типовой этаж 14–24): масштаб, поворот на 0/90/180/270° и сдвиг подбираются
корреляцией среза стен 14-го этажа с толстыми линиями иконки. Ноль по высоте — пол 1-го этажа (земля).

Запуск: python scripts/make-nukus-ifc.py   (нужны ifcopenshell, numpy, opencv-python-headless, shapely)
Пути — NUKUS_IFC, NUKUS_CLAD или самые новые файлы по маскам в SOURCES.
Контроль совмещения — .model-debug/nukus-ifc.png (типовой этаж) и nukus-ifc-ground.png (срез «печати»).
"""

import glob
import importlib.util
import io
import json
import os
import pickle
import struct
import sys
import time
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SLUG = "nukus"
OUT_DIR = ROOT / "public" / "projects" / SLUG
DEBUG_DIR = ROOT / ".model-debug"
SRC_DIR = ROOT.parent / "assets" / "revit files" / "nukus"
# Цвета карточки — как у квартиры (ответ владельца 9: «Nukus в цветах квартиры»). Пока проекта нет
# в content/projects.json, палитра берётся отсюда.
PALETTE = {"bg": "#3a2f2c", "ink": "#b39373"}


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ifc = load("make_school_ifc", "make-school-ifc.py")
dc = load("make_datacentr_ifc", "make-datacentr-ifc.py")

# Отметки, м: пол 1-го этажа (земля), 4-й этаж (первый жилой — ниже стилобат из условных стен), 14-й этаж
GROUND = 0.0
FLOOR4 = 15.3
FLOOR14 = 48.3
# Срез для совмещения — типовой 14-й этаж (он на иконке); для «печати» и plate.png — SCAN_Z
REG_Z = FLOOR14 + 1.2
SCAN_Z = FLOOR14 + 1.2
# Масштаб иконки, px на метр — диапазон поиска
SCALES = np.arange(14, 30, 0.1)
GRID = 0.01
# Двери и ограждения — изделий много (168 балконных дверей, 84 балконных блока, 248 ограждений): сетка
# крупнее, мелочь (ручки, петли, уплотнители) отбрасывается. Окна — бруски рамы (window_frames), без склейки
GRID_SMALL = {"IfcDoor": 0.04, "Rail": 0.03}
MIN_PIECE = {"IfcDoor": 0.15, "Rail": 0.1}
EDGE_ANGLE = 30
EDGE_MATS = {"wall", "panel", "slab"}
EDGE_MIN = 0.25
SKIP = {"IfcOpeningElement", "IfcSpace", "IfcAnnotation", "IfcGrid", "IfcSite", "IfcBuilding", "IfcBuildingStorey"}
WALLS = ("IfcWall", "IfcWallStandardCase")

# Облицовка: материал лица → материал ProjectModel (белые — W, чёрные — G; у 2 кассет лицо без материала — W)
MAT_W = "white"
MAT_G = "dark"
# Плоскости одной кассеты: группировка по нормали (шаг 1/CLAD_ANG) и отступу CLAD_TOL; уже CLAD_MIN_SIDE —
# дуги гибов и кромки листа; плоскость, заполняющая свой габарит меньше чем на CLAD_FILL, — подгиб-рамка
# за лицом (её не видно)
CLAD_ANG = 20
CLAD_TOL = 0.004
CLAD_MIN_SIDE = 0.005
CLAD_FILL = 0.5
# Кассеты мельче этого (диагональ габарита, м) — заглушки «касет для дирка» 5 см — выбрасываются
CLAD_MIN_SIZE = 0.1
# Контур рисуется у плоскостей кассет шире этого (м): лицо, откосы; узкие отгибы — без контура
OUTLINE_MIN = 0.1
# Отгибы кассет (полосы уже RETURN_MAX по краям лица): 30 тыс. прямоугольников из 41,5 тыс., ≈60 тыс.
# треугольников и ≈0,4 МБ GLB; видны только вблизи — швы фасада читаются объёмными. NUKUS_RETURNS=0 — без них
CLAD_RETURNS = os.environ.get("NUKUS_RETURNS", "1") != "0"
RETURN_MAX = 0.06

# Версия разбора (building, cladding): поменять — и кэш .model-debug/nukus-parts.pkl пересоберётся
PARTS_VERSION = 2
SOURCES = {
    "building": ("*здание*.ifc", "NUKUS_IFC"),
    "cladding": ("*лицевые грани*.bin", "NUKUS_CLAD"),
}


def newest(pattern, env):
    if os.environ.get(env):
        return Path(os.environ[env])
    files = sorted(glob.glob(str(SRC_DIR / pattern)), key=os.path.getmtime)
    return Path(files[-1]) if files else None


def classify(cls, name, rgb, transp):
    """Материал ProjectModel для элемента здания; None — выбросить."""
    lum = sum(rgb) / 3
    if cls == "IfcBuildingElementProxy":
        # Ограждения балконов (DirectShape): алюминиевые профили, поручни; чёрные уплотнители EPDM — мелочь
        return None if lum < 0.3 else "frame"
    if cls in ("IfcSlab", "IfcRoof"):
        return "slab"
    if cls in WALLS or cls == "IfcColumn":
        return "wall"
    if cls == "IfcPlate":
        return "glass" if ifc.is_glass(rgb, transp) else "metal"
    return ifc.bucket(cls, rgb, transp)


def building(path):
    """Здание из IFC: [(класс, материал, вершины, треугольники)]; ограждения — класс «Rail», окна — «Window»
    (рама брусками вокруг стёкол, window_frames)."""
    parts = []
    stat = {"windows": 0, "window_tris_in": 0}
    for el, cls, v, tri, mids, mats in dc.iterate(path):
        if cls in SKIP or not len(v) or v[:, 2].max() <= GROUND + 0.001:
            continue
        name = getattr(el, "ObjectType", None) or el.Name or ""
        own = []
        for mi, m in enumerate(mats):
            sel = tri[mids == mi]
            if not len(sel):
                continue
            rgb = tuple(m.diffuse.components) if m.diffuse else (0.8, 0.8, 0.8)
            transp = m.transparency if m.transparency == m.transparency else 0.0
            mat = classify(cls, name, rgb, transp or 0.0)
            if mat:
                own.append(("Rail" if cls == "IfcBuildingElementProxy" else cls, mat, v, sel))
        if cls == "IfcWindow":
            frame = [t for _, m, _, t in own if m in ("metal", "frame")]
            glass = [t for _, m, _, t in own if m == "glass"]
            if frame and glass:
                stat["windows"] += 1
                stat["window_tris_in"] += len(tri)
                own = window_frames(v, np.concatenate(frame), np.concatenate(glass))
        parts += own
    return parts, stat


# Коробка по 8 углам (порядок: a быстрее всего, потом b, потом n) — грани наружу при правой тройке a, b, n
# (обход обратный, чем у doors в make-datacentr-ifc.py: там грани смотрят внутрь)
BOX = np.array([[0, 3, 1], [0, 2, 3], [4, 7, 6], [4, 5, 7], [0, 5, 4], [0, 1, 5],
                [2, 7, 3], [2, 6, 7], [0, 6, 2], [0, 4, 6], [1, 7, 5], [1, 3, 7]])


def components(tri):
    """Номер связного куска (по общим вершинам) для каждого треугольника."""
    label = np.arange(tri.max() + 1)
    while True:
        m = label[tri].min(1)
        new = label.copy()
        for j in range(3):
            np.minimum.at(new, tri[:, j], m)
        new = new[new]
        if np.array_equal(new, label):
            return np.unique(label[tri[:, 0]], return_inverse=True)[1].ravel()
        label = new


def window_frames(v, frame, glass):
    """Окно → бруски рамы вокруг стёкол + стёкла одним четырёхугольником.
    В семействе окна P3 рама — профиль ПВХ со всеми камерами и уплотнителями (≈870 треугольников на окно),
    с карточки это просто рама. Плоскость окна — по стеклу; габарит рамы — по её вершинам; стеклопакеты —
    связные куски стекла; всё, что внутри габарита и не стекло, — бруски (сетка по краям стёкол, клетки без
    стекла сливаются в полосы). Монтажная пена (жёлтое кольцо вокруг рамы) — за откосами, в макет не идёт."""
    pg = v[glass]
    ng = np.cross(pg[:, 1] - pg[:, 0], pg[:, 2] - pg[:, 0])
    n = ng[np.argmax(np.linalg.norm(ng, axis=1))]
    n /= np.linalg.norm(n)
    a = np.array([0.0, 0.0, 1.0]) - n * n[2]
    a /= np.linalg.norm(a)
    b = np.cross(n, a)
    pm = v[np.unique(frame)]
    A, B, N = pm @ a, pm @ b, pm @ n
    panes = []
    lab = components(glass)
    for c in range(lab.max() + 1):
        q = v[np.unique(glass[lab == c])]
        panes.append(((q @ a).min(), (q @ a).max(), (q @ b).min(), (q @ b).max(), (q @ n).mean()))
    snap = lambda xs: np.unique(np.round(np.array(xs) / 0.002) * 0.002)
    As = snap([A.min(), A.max()] + [x for p in panes for x in p[:2]])
    Bs = snap([B.min(), B.max()] + [x for p in panes for x in p[2:4]])
    am, bm = (As[1:] + As[:-1]) / 2, (Bs[1:] + Bs[:-1]) / 2
    covered = np.zeros((len(am), len(bm)), bool)
    for a0, a1, b0, b1, _ in panes:
        covered |= ((am > a0) & (am < a1))[:, None] & ((bm > b0) & (bm < b1))[None, :]
    # Полосы по рядам, одинаковые полосы соседних рядов — в одну
    runs = {}
    for i in range(len(am)):
        j = 0
        while j < len(bm):
            if covered[i, j]:
                j += 1
                continue
            k = j
            while k + 1 < len(bm) and not covered[i, k + 1]:
                k += 1
            runs.setdefault((j, k), []).append(i)
            j = k + 1
    boxes = []
    for (j, k), rows in runs.items():
        start = rows[0]
        for r, nxt in zip(rows, rows[1:] + [None]):
            if nxt != r + 1:
                boxes.append((As[start], As[r + 1], Bs[j], Bs[k + 1]))
                start = nxt
    n0, n1 = N.min(), N.max()
    corners = [[a * sa + b * sb + n * sn for sn in (n0, n1) for sb in (b0, b1) for sa in (a0, a1)] for a0, a1, b0, b1 in boxes]
    bv = np.array(corners).reshape(-1, 3)
    bt = np.concatenate([BOX + 8 * i for i in range(len(boxes))])
    gq = [np.array([a * sa + b * sb + n * nn for sa, sb in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))])
          for a0, a1, b0, b1, nn in panes]
    out = [("Window", "metal", bv, bt)]
    out.append(dc.quads_part("Window", "glass", gq))
    return out


def read_cladding(path):
    """Выгрузка лицевых граней облицовки (NKF1): [(id, семейство, тип, номера материалов, треугольники N×3×3)]
    и материалы [(имя, rgb)]. Формат: «NKF1», int32 число материалов, по каждому строка (.NET BinaryWriter:
    длина 7-битным кодом + UTF-8) и 3 байта цвета; int32 число элементов, по каждому int64 id, строки семейства
    и типа, int32 число треугольников и столько записей (int16 материал, 9 × float32 координаты, м)."""
    b = io.BytesIO(path.read_bytes())

    def text():
        n = shift = 0
        while True:
            c = b.read(1)[0]
            n |= (c & 0x7F) << shift
            shift += 7
            if not c & 0x80:
                break
        return b.read(n).decode("utf-8")

    if b.read(4) != b"NKF1":
        raise SystemExit(f"nukus: не тот формат облицовки — {path}")
    mats = [(text(), tuple(b.read(3))) for _ in range(struct.unpack("<i", b.read(4))[0])]
    rec = np.dtype([("m", "<i2"), ("p", "<f4", (9,))])
    out = []
    for _ in range(struct.unpack("<i", b.read(4))[0]):
        eid = struct.unpack("<q", b.read(8))[0]
        fam, typ = text(), text()
        nt = struct.unpack("<i", b.read(4))[0]
        a = np.frombuffer(b.read(nt * rec.itemsize), rec)
        out.append((eid, fam.strip(), typ, a["m"].copy(), a["p"].reshape(-1, 3, 3).astype(np.float64)))
    return out, mats


def cassette_skin(p):
    """Лицевые треугольники кассеты → прямоугольники [(4 угла по обходу наружу, меньшая сторона)].
    Для каждого направления граней — самая большая плоскость (лицо, отгиб) по своему габариту."""
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    a = np.linalg.norm(n, axis=1)
    ok = a > 1e-12
    p, n, a = p[ok], n[ok] / a[ok, None], a[ok] / 2
    d = np.einsum("ij,ij->i", n, p[:, 0])
    qn = np.round(n * CLAD_ANG).astype(np.int64)
    _, g = np.unique(np.column_stack([qn, np.round(d / CLAD_TOL).astype(np.int64)]), axis=0, return_inverse=True)
    g = g.ravel()
    best = {}
    for gi in range(g.max() + 1):
        sel = g == gi
        nn = n[sel].mean(0)
        nn /= np.linalg.norm(nn)
        ref = np.array([0.0, 0.0, 1.0]) if abs(nn[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        u = np.cross(nn, ref)
        u /= np.linalg.norm(u)
        w = np.cross(nn, u)
        pts = p[sel].reshape(-1, 3)
        rect = cv2.minAreaRect(np.column_stack([pts @ u, pts @ w]).astype(np.float32))
        if min(rect[1]) < CLAD_MIN_SIDE:
            continue
        area, k = a[sel].sum(), tuple(qn[sel][0])
        if k not in best or best[k][0] < area:
            best[k] = (area, rect, nn, u, w, (pts @ nn).mean())
    out = []
    for area, rect, nn, u, w, dd in best.values():
        if area < CLAD_FILL * rect[1][0] * rect[1][1]:
            continue
        q = np.array([nn * dd + u * x + w * y for x, y in cv2.boxPoints(rect).astype(np.float64)])
        if np.cross(q[1] - q[0], q[2] - q[0]) @ nn < 0:
            q = q[::-1]
        out.append((q, float(min(rect[1]))))
    return out


def cladding(path):
    """Облицовка: части [(класс, материал, вершины, треугольники)], контуры N×2×3, сводка."""
    els, mats = read_cladding(path)
    dark = np.array(["чёрн" in name.lower() for name, _ in mats])
    quads = {MAT_W: [], MAT_G: []}
    outline = []
    stat = {"elements": len(els), "tris_in": 0, "small": 0}
    for eid, fam, typ, m, p in els:
        stat["tris_in"] += len(p)
        pts = p.reshape(-1, 3)
        if np.linalg.norm(pts.max(0) - pts.min(0)) < CLAD_MIN_SIZE:
            stat["small"] += 1
            continue
        # Цвет — по большей площади лица (у кассет один цвет; отливы — чёрные)
        area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
        mat = MAT_G if area[dark[m]].sum() > area[~dark[m]].sum() else MAT_W
        skin = cassette_skin(p)
        widest = max(side for _, side in skin)
        for q, side in skin:
            if not CLAD_RETURNS and side < RETURN_MAX and side < widest:
                continue
            quads[mat].append(q)
            if side >= OUTLINE_MIN:
                outline.append(q)
    parts = [dc.quads_part("Quad", mat, qs) for mat, qs in quads.items() if qs]
    stat["quads"] = sum(len(qs) for qs in quads.values())
    return parts, dc.outlines(outline), stat


def register(walls):
    """Совмещение среза стен с иконкой — register из make-datacentr-ifc.py (он берёт иконку, палитру и
    диапазон масштабов из своего модуля — подставляем наши)."""
    dc.SLUG, dc.PALETTE, dc.SCALES = SLUG, PALETTE, SCALES
    return dc.register(walls)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    t0 = time.time()
    step = lambda what: print(f"  {time.time() - t0:6.0f} с — {what}")
    paths = {key: newest(*SOURCES[key]) for key in SOURCES}
    for key, p in paths.items():
        if not p or not p.exists():
            print(f"nukus (IFC): файл не найден — {key}: {p}; макет не обновлён")
            return
    # Разбор IFC и облицовки — минута; результат кэшируется, пока не сменится файл или PARTS_VERSION
    cache = DEBUG_DIR / f"{SLUG}-parts.pkl"
    stamp = [(str(p), p.stat().st_mtime) for p in paths.values()] + [PARTS_VERSION, CLAD_RETURNS]
    data = pickle.loads(cache.read_bytes()) if cache.exists() else None
    if not data or data[0] != stamp:
        b_parts, bstat = building(paths["building"])
        c_parts, outline_segs, cstat = cladding(paths["cladding"])
        DEBUG_DIR.mkdir(exist_ok=True)
        cache.write_bytes(pickle.dumps((stamp, (b_parts, bstat, c_parts, outline_segs, cstat))))
    else:
        b_parts, bstat, c_parts, outline_segs, cstat = data[1]
    print(f"nukus: облицовка — {cstat['elements']} элементов, {round(cstat['tris_in'] / 1000)} тыс. лицевых "
          f"треугольников → {cstat['quads']} прямоугольников; заглушек мельче {CLAD_MIN_SIZE} м выброшено {cstat['small']}; "
          f"окон {bstat['windows']} ({round(bstat['window_tris_in'] / 1000)} тыс. треугольников → бруски рамы)")
    step("источники прочитаны")

    # ── Совмещение: срез стен типового этажа с иконкой ──
    k, rot, ox, oz, score, icon = register(dc.wall_cut(b_parts, REG_Z))
    scan_cut = dc.wall_cut(b_parts, SCAN_Z)
    step(f"совмещение: поворот {rot * 90}°, совпадение {score:.2f}")

    # IFC (x, y, z) → карточка (x, высота, z)
    def to_card(p):
        q = dc.plan_rot(p[..., :2], rot)
        return np.stack([q[..., 0] * k + ox, (p[..., 2] - GROUND) * k, q[..., 1] * k + oz], axis=-1)

    # Всё на уровне земли и ниже прячет карточка
    parts = [
        (cls, mat, v, tri[keep])
        for cls, mat, v, tri in b_parts + c_parts
        for keep in [v[tri][:, :, 2].max(1) > GROUND + 0.001]
        if keep.any()
    ]

    # Совпадающие грани разных элементов здания мерцали бы (торцы плит в плоскости стен и т.п.); облицовку не трогаем
    solid = [i for i, (c, *_) in enumerate(parts) if c != "Quad"]
    tris, n_co = dc.remove_coincident([(parts[i][1], parts[i][2], parts[i][3]) for i in solid], skip=("glass",))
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
        if not len(tri):
            continue
        used, t = np.unique(tri, return_inverse=True)
        buckets.setdefault(mat, {}).setdefault(GRID_SMALL.get(cls, GRID), []).append((v[used], t.reshape(-1, 3)))
    meshes, edge_segs = [], [outline_segs]
    edge_stat = {"контуры кассет": len(outline_segs)}
    tris_in = tris_out = 0
    tri_stat = {}
    for mat in sorted(set(buckets) | {m for m, *_ in quads}):
        vs, ts, off = [], [], 0
        for grid, group in buckets.get(mat, {}).items():
            gv = np.concatenate([v for v, _ in group])
            gt = np.concatenate([t + o for (_, t), o in zip(group, np.cumsum([0] + [len(v) for v, _ in group[:-1]]))])
            tris_in += len(gt)
            gv, gt = ifc.simplify(gv, gt, grid)
            if mat in EDGE_MATS:
                e = gv[ifc.feature_edges(gv, gt, EDGE_ANGLE)]
                e = e[np.linalg.norm(e[:, 0] - e[:, 1], axis=1) >= EDGE_MIN]
                edge_segs.append(e)
                edge_stat[f"{mat}/{grid}"] = len(e)
            vs.append(gv)
            ts.append(gt + off)
            off += len(gv)
        for qm, qv, qt in quads:  # прямоугольники кассет — без склейки: иначе соседние сливаются и швы пропадают
            if qm == mat:
                tris_in += len(qt)
                vs.append(qv)
                ts.append(qt + off)
                off += len(qv)
        v, t = np.concatenate(vs), np.concatenate(ts)
        tris_out += len(t)
        tri_stat[mat] = len(t)
        meshes.append((mat, 4, to_card(v), t))
    segs = np.concatenate(edge_segs)
    n_raw = len(segs)
    segs = dc.merge_collinear(segs)
    print(f"  рёбра: {round(n_raw / 1000)} → {round(len(segs) / 1000)} тыс. после склейки по прямой")
    # Общие концы отрезков — одна вершина (с индексами): рёбра без этого — треть веса GLB
    ev = segs.reshape(-1, 3)
    _, first, inv = np.unique(np.round(ev / 1e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    meshes.append(("edges", 1, to_card(ev[first]), inv.reshape(-1, 2)))

    glb = ifc.write_glb(meshes)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    DEBUG_DIR.mkdir(exist_ok=True)
    raw = DEBUG_DIR / f"{SLUG}-ifc-raw.glb"
    raw.write_bytes(glb)
    packed = ifc.pack(raw, OUT_DIR / "model.glb")
    step("GLB записан")
    print("  рёбра:", ", ".join(f"{k} {round(n / 1000)} тыс." for k, n in edge_stat.items()))
    print("  треугольники:", ", ".join(f"{m} {round(n / 1000, 1)} тыс." for m, n in tri_stat.items()))

    # ── Метаданные: контур здания (вписывание камеры) и срез стен («печать») ──
    SC = 50 / k  # px на единицу карточки — 50 px на метр, как у школы
    card_xz = lambda t: to_card(t)[..., [0, 2]]
    solid_cls = WALLS + ("IfcSlab", "IfcColumn", "Quad")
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
    wall_mask = ifc.raster(card_xz(scan_cut), to_px, size)
    scan = rings(wall_mask, 1.5, cv2.RETR_CCOMP)

    card = np.concatenate([to_card(v[t]).reshape(-1, 3) for *_, v, t in parts])
    ifc.write_plate(card_xz(scan_cut), OUT_DIR / "plate.png", slug=SLUG, palette=PALETTE)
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

    # ── Контроль: срез типового этажа (красный) и срез «печати» (зелёный) поверх иконки ──
    n = icon.shape[1]
    for cut, col, name in ((dc.wall_cut(parts, REG_Z), (0, 0, 150), "ifc"), (scan_cut, (0, 140, 0), "ifc-ground")):
        dbg = icon[:, :, :3].copy()
        over = np.zeros(dbg.shape[:2], np.uint8)
        for tr in np.int32(np.round((card_xz(cut) + 0.5) * n)):
            cv2.fillConvexPoly(over, tr, 255)
        dbg[over > 0] = (0.4 * dbg[over > 0] + col).astype(np.uint8)
        cv2.imwrite(str(DEBUG_DIR / f"{SLUG}-{name}.png"), dbg)

    kb = lambda b: f"{round(b / 1024)} КБ"
    print(
        f"nukus (IFC): {len(parts)} частей, масштаб {k * n:.2f} px/м, поворот {rot * 90}°, совпадение {score:.2f}; "
        f"{round(tris_in / 1000)} → {round(tris_out / 1000)} тыс. треугольников, "
        f"{round(len(segs) / 1000)} тыс. рёбер, model.glb {kb(len(glb))} → {kb(packed)}, высота {meta['height']}; "
        f"материалы: {', '.join(m for m, *_ in meshes)}"
    )


if __name__ == "__main__":
    main()
