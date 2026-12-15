"""
3D-макет квартиры Nurafshon (XONADON, интерьер, 2026) из экспорта Revit (IFC) →
public/projects/nurafshon/model.glb (+ model.json, plate.png).

«Кукольный домик» без потолка, по образцу make-flat-ifc.py (общие шаги — make-school-ifc.py,
совмещение с иконкой — register из make-datacentr-ifc.py):
  1. IFC выгружен из «Nurafshon — квартира.rvt» (3D-вид, детализация «Высокая», IFC2x3 CV 2.0;
     у дверей при «Средней» геометрии нет) — в файле только квартира. Разбор IFC идёт ~3 мин,
     поэтому кэшируется в .model-debug/nurafshon-parts.pkl (пересоздаётся при новом IFC).
  2. Потолок снимаем: IfcCovering, короба и кессон потолка, встроенные светильники, люстру,
     светодиодные ленты. Мелочь инженерии (розетки, выключатели, выводы, домофон, щит, термостат),
     плинтусы, швы плитки и тюль на карточке не видны — тоже убираем. Полы — сама карточка.
     Тяжёлые мягкие и декоративные изделия склеиваются крупнее (GRID_BY_NAME).
  3. Элементы раскладываются по материалам ProjectModel по классу IFC, названию и цвету стиля:
     стены, облицовка санузла (tile), мебель и фасады МДФ (furn), мягкая мебель (fabric), стулья (chair),
     сантехника и техника (white / dark / metal), латунь и розовое золото (wood), зеркала (pane), стекло.
  4. Грани корпусов за фасадами МДФ (hide_behind_facades), совпадающие грани разных элементов и
     скрытые стыки стен (remove_internal) убираются; всё обрезается по верху стен WALL_TOP.
  5. Совмещение: низ стен (план с проёмами дверей) ↔ толстые линии значка, масштаб и поворот подбираются.

Запуск: python scripts/make-nurafshon-ifc.py [путь к .ifc]  (npm run models:nurafshon;
нужны ifcopenshell, numpy, opencv-python-headless, shapely ≥ 2.1).
Путь по умолчанию — NURAFSHON_IFC или самый новый .ifc в assets/revit files/nurafshon (в git не кладём).
Контроль совмещения — .model-debug/nurafshon-ifc.png.
"""

import importlib.util
import json
import os
import pickle
import sys
import time
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SLUG = "nurafshon"
OUT_DIR = ROOT / "public" / "projects" / SLUG
DEBUG_DIR = ROOT / ".model-debug"
SRC_DIR = ROOT.parent / "assets" / "revit files" / "nurafshon"
CACHE = DEBUG_DIR / "nurafshon-parts.pkl"
PARTS_VERSION = 1


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ifc = load("make_school_ifc", "make-school-ifc.py")
flat = load("make_flat_ifc", "make-flat-ifc.py")
dc = load("make_datacentr_ifc", "make-datacentr-ifc.py")

# Отметка чистого пола
FLOOR0 = 0.0
# Верх стен, м: всё выше (торцы коробов, кессон, верх штор и шкафов до перекрытия) обрезается
WALL_TOP = 3.07
SCAN_Y = 1.2
GRID = 0.01
# Сетка склейки по классу (Chair — стулья: тонкие ножки и сиденья не должны слипаться)
GRID_SMALL = {"Chair": 0.006}
# Крупнее — у тяжёлых мягких и декоративных изделий (ткань, каннелюры, решётки): в IFC это сотни
# тысяч треугольников (фриз детской — 203 тыс., текстиль двухъярусной кровати — 178 тыс.),
# на карточке форма та же. Часть названия (нижний регистр) → шаг сетки, м
GRID_BY_NAME = {
    "фриз": 0.025, "кровать двухъярусная": 0.04, "диван": 0.03, "кровать —": 0.03, "подушк": 0.025,
    "пуф": 0.02, "кресло": 0.02, "кондиционер": 0.02, "решётка": 0.02, "декор": 0.02, "шторы": 0.03,
    "кулер": 0.02, "варочная": 0.02, "душевая": 0.015, "молдинг стеновой": 0.015,
}
# Куски мельче (ручки, крепёж, флаконы) у этих классов отбрасываются, м
MIN_PIECE = {
    "IfcDoor": 0.12, "IfcWindow": 0.12, "IfcFurnishingElement": 0.05,
    "IfcFlowTerminal": 0.05, "IfcBuildingElementProxy": 0.06,
}
EDGE_ANGLE = 30
EDGE_MATS = {"wall", "panel", "tile", "furn", "wood", "white"}
FLAT_MATS = ("wall", "panel", "tile")
SKIP = {
    "IfcOpeningElement", "IfcSpace", "IfcAnnotation", "IfcGrid", "IfcSite", "IfcBuilding", "IfcBuildingStorey",
    "IfcCovering", "IfcFlowFitting", "IfcFlowController", "IfcDistributionPort",
}
WALLS = ("IfcWall", "IfcWallStandardCase")
# Потолок, свет на потолке, инженерия и мелочь — не нужны (части названий, в нижнем регистре).
# Тюль — полупрозрачные складки перед окнами (27 тыс. треугольников, сеткой не упрощаются): на карточке
# только рябь, окна за ним не видны. Шторы остаются.
DROP = (
    "тюль",
    "короб потолка", "короб над шкафом", "кессон", "светильник", "светодиод", "подсветка led", "люстра",
    "розетка", "выключатель", "вывод", "домофон", "щит квартирный", "термостат", "плинтус", "швы плитки", "трап",
)
# Цвет «свечения» светодиодных лент внутри мебели (детали NF Деталь)
LED_RGB = (1.0, 0.96, 0.84)
FACADES = "nf фасад"  # двери шкафов (NF Фасад МДФ …) перед корпусами
SOFT = ("диван", "кровать", "кресло", "пуф", "подушк", "плед", "матрас", "валик", "мягкая", "ковёр", "штор")
WHITE = (
    "абажур", "кондиционер", "кулер", "радиатор", "стиральная машина — корпус", "столешница", "холст",
    "полотенца", "туалетная бумага", "декор", "часы", "раковин", "ванна", "унитаз", "мойка", "штора рулонная",
)
PANEL = ("карниз", "молдинг", "стеновая панель", "фриз")


def bucket(cls, name, rgb, transparency):
    """Материал ProjectModel для элемента; None — элемент не нужен."""
    n = name.lower()
    if any(k in n for k in DROP):
        return None
    if cls in WALLS:
        return "tile" if "керамогранит" in n else "wall"
    if cls == "IfcSlab":
        return None  # полы — это сама карточка
    if cls in ("IfcDoor", "IfcWindow"):
        return ifc.bucket(cls, rgb, transparency)
    if all(abs(a - b) < 0.011 for a, b in zip(rgb, LED_RGB)):
        return None
    lum = sum(rgb) / 3
    if transparency > 0.2 or "стеклопакет" in n or "— вода" in n:
        return "glass"
    if "зеркало" in n and "рама" not in n and "часы" not in n:
        return "pane"
    if "телевизор" in n:
        return "screen"
    if "стул — сиденье" in n:
        return "chair"
    if rgb[0] - rgb[2] >= 0.14:
        return "wood"  # латунь, розовое золото, дерево тауп
    if lum < 0.2:
        return "dark"  # техника, чёрные рамы
    if any(k in n for k in SOFT):
        return "fabric"
    if "керамогранит" in n:
        return "tile"
    if any(k in n for k in WHITE):
        return "white"
    if any(k in n for k in PANEL):
        return "panel"
    if cls != "IfcFurnishingElement" and lum < 0.75:
        return "metal"  # вытяжка, барабан, опоры
    return "furn"


def grid_of(cls, name):
    if cls in GRID_SMALL:
        return GRID_SMALL[cls]
    n = name.lower()
    return next((g for k, g in GRID_BY_NAME.items() if k in n), GRID)


def default_ifc():
    env = os.environ.get("NURAFSHON_IFC")
    if env:
        return Path(env)
    found = sorted(SRC_DIR.glob("*.ifc"), key=lambda p: p.stat().st_mtime)
    return found[-1] if found else SRC_DIR / "Nurafshon — квартира.ifc"


def tessellate(path):
    """Элементы IFC: [{cls, name, v, tri, mids, mats}] — с кэшем (разбор файла ~3 мин)."""
    st = path.stat()
    key = (PARTS_VERSION, path.name, st.st_size, int(st.st_mtime))
    if CACHE.exists():
        data = pickle.loads(CACHE.read_bytes())
        if isinstance(data, dict) and data.get("key") == key:
            return data["els"]
    import ifcopenshell
    import ifcopenshell.geom

    f = ifcopenshell.open(str(path))
    settings = ifcopenshell.geom.settings()
    settings.set("use-world-coords", True)
    it = ifcopenshell.geom.iterator(settings, f, os.cpu_count() or 4)
    if not it.initialize():
        raise SystemExit("IFC: нет геометрии")
    els = []
    while True:
        shape = it.get()
        el = f.by_id(shape.id)
        g = shape.geometry
        mats = [
            (m.name, tuple(m.diffuse.components) if m.diffuse else None,
             (m.transparency if m.transparency == m.transparency else 0.0) or 0.0)
            for m in g.materials
        ]
        els.append({
            "id": shape.id, "tag": el.Tag, "cls": el.is_a(),
            "name": getattr(el, "ObjectType", None) or el.Name or "",
            "v": np.asarray(g.verts, dtype=np.float64).reshape(-1, 3),
            "tri": np.asarray(g.faces, dtype=np.int64).reshape(-1, 3),
            "mids": np.asarray(g.material_ids, dtype=np.int64),
            "mats": mats,
        })
        if not it.next():
            break
    DEBUG_DIR.mkdir(exist_ok=True)
    CACHE.write_bytes(pickle.dumps({"key": key, "els": els}))
    return els


def split(els):
    """Элементы → части (класс, название, материал, вершины, треугольники)."""
    parts = []
    for e in els:
        cls = e["cls"]
        if cls in SKIP or not len(e["v"]):
            continue
        for mi, (_, rgb, transp) in enumerate(e["mats"]):
            sel = e["tri"][e["mids"] == mi]
            if not len(sel):
                continue
            mat = bucket(cls, e["name"], rgb or (0.8, 0.8, 0.8), transp)
            if mat:
                parts.append(("Chair" if mat == "chair" else cls, e["name"], mat, e["v"], sel))
    return parts


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ifc_path = Path(sys.argv[1]) if len(sys.argv) > 1 else default_ifc()
    if not ifc_path.exists():
        print(f"{SLUG} (IFC): файл не найден — {ifc_path}; макет не обновлён")
        return
    t0 = time.perf_counter()
    lap = lambda what: print(f"  {what}: {time.perf_counter() - t0:.0f} с", flush=True)
    parts = split(tessellate(ifc_path))
    lap("разбор IFC")
    parts, hidden = flat.hide_behind_facades(parts, key=FACADES)
    print(f"{SLUG} (IFC): граней корпусов за фасадами убрано {hidden}")
    lap("фасады")
    tris, n_co = ifc.remove_coincident([(m, v, t) for _, _, m, v, t in parts], skip=("glass",))
    parts = [(c, nm, m, v, t) for (c, nm, m, v, _), t in zip(parts, tris) if len(t)]
    print(f"{SLUG} (IFC): совпадающих граней убрано {n_co}")
    lap("совпадающие грани")

    # ── Совмещение: низ стен — план с проёмами дверей, как на значке (без облицовки санузла) ──
    def wall_base(cls_ok):
        out = []
        for cls, name, mat, v, tri in parts:
            if cls in WALLS and mat == "wall" and cls_ok(name.lower()):
                t = v[tri]
                n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
                low = (np.abs(n[:, 2]) > 0.5 * np.linalg.norm(n, axis=1)) & (t[:, :, 2].max(1) < FLOOR0 + 0.02)
                if low.any():
                    out.append(t[low])
        return np.concatenate(out)

    ground = wall_base(lambda n: "короб инсталляции" not in n)
    dc.SLUG, dc.SCALES = SLUG, np.arange(52, 70, 0.1)
    dc.PALETTE = flat.mm.load_palette()[SLUG]
    k, rot, ox, oz, score, icon = dc.register(ground)

    def to_card(p):
        q = dc.plan_rot(p[..., :2], rot)
        return np.stack([q[..., 0] * k + ox, (p[..., 2] - FLOOR0) * k, q[..., 1] * k + oz], axis=-1)

    # Всё на уровне пола и ниже прячет карточка (ковёр — 2 см, остаётся)
    parts = [
        (cls, name, mat, v, tri[keep])
        for cls, name, mat, v, tri in parts
        for keep in [v[tri][:, :, 2].max(1) > FLOOR0 + 0.001]
        if keep.any()
    ]
    # Всё — не выше верха стен
    parts = [
        (cls, name, mat, np.column_stack([v[:, :2], np.minimum(v[:, 2], FLOOR0 + WALL_TOP)]), tri)
        for cls, name, mat, v, tri in parts
    ]

    # ── Корзины ──
    buckets = {}
    for cls, name, mat, v, tri in parts:
        if cls in MIN_PIECE:
            tri = ifc.drop_small_pieces(v, tri, MIN_PIECE[cls])
            if not len(tri):
                continue
        used, t = np.unique(tri, return_inverse=True)
        buckets.setdefault(mat, {}).setdefault(grid_of(cls, name), []).append((v[used], t.reshape(-1, 3)))
    meshes, edge_segs, simple = [], [], {}
    tris_in = tris_out = 0
    for mat in sorted(buckets):
        vs, ts, off = [], [], 0
        for grid, group in buckets[mat].items():
            gv = np.concatenate([v for v, _ in group])
            gt = np.concatenate([t + o for (_, t), o in zip(group, np.cumsum([0] + [len(v) for v, _ in group[:-1]]))])
            tris_in += len(gt)
            gv, gt = ifc.simplify(gv, gt, grid)
            vs.append(gv)
            ts.append(gt + off)
            off += len(gv)
        simple[mat] = (np.concatenate(vs), np.concatenate(ts))
    lap("упрощение")
    internal = flat.remove_internal(simple, ("wall",))
    stat = {}
    for mat, (v, t) in simple.items():
        tris_out += len(t)
        stat[mat] = len(t)
        meshes.append((mat, 4, to_card(v), t))
    surf = np.concatenate([v[t] for mat, (v, t) in simple.items() if mat in FLAT_MATS])
    seams = 0
    for mat, (v, t) in simple.items():
        if mat in EDGE_MATS:
            e = ifc.feature_edges(v, t, EDGE_ANGLE)
            if mat in FLAT_MATS:
                n0 = len(e)
                e = flat.seam_filter(v, t, e, surf)
                seams += n0 - len(e)
            edge_segs.append(v[e])
    segs = np.concatenate(edge_segs)
    ev = segs.reshape(-1, 3)
    meshes.append(("edges", 1, to_card(ev), np.arange(len(ev)).reshape(-1, 2)))

    lap("рёбра")
    glb = ifc.write_glb(meshes)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    DEBUG_DIR.mkdir(exist_ok=True)
    raw = DEBUG_DIR / f"{SLUG}-ifc-raw.glb"
    raw.write_bytes(glb)
    packed = ifc.pack(raw, OUT_DIR / "model.glb")

    # ── Метаданные: контур (вписывание камеры) и срез стен («печать»), в координатах карточки ──
    SC = 50 / k  # px на единицу карточки — 50 px на метр, как у школы
    card_xz = lambda t: to_card(t)[..., [0, 2]]
    solid = WALLS + ("IfcWindow", "IfcDoor")
    allc = np.concatenate([card_xz(v[t]) for cls, _, _, v, t in parts if cls in solid])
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
    ifc.write_plate(card_xz(ground), OUT_DIR / "plate.png", slug=SLUG, palette=dc.PALETTE)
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
        "buildMs": 3200,
        "source": ifc_path.name,
    }
    (OUT_DIR / "model.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # ── Контроль: низ стен IFC (красный) поверх значка ──
    n = icon.shape[1]
    dbg = icon[:, :, :3].copy()
    over = np.zeros(dbg.shape[:2], np.uint8)
    for tr in np.int32(np.round((card_xz(ground) + 0.5) * n)):
        cv2.fillConvexPoly(over, tr, 255)
    dbg[over > 0] = (0.4 * dbg[over > 0] + [0, 0, 150]).astype(np.uint8)
    cv2.imwrite(str(DEBUG_DIR / f"{SLUG}-ifc.png"), dbg)

    kb = lambda b: f"{round(b / 1024)} КБ"
    print(
        f"{SLUG} (IFC): {len(parts)} частей, масштаб {k * n:.2f} px/м, поворот {rot * 90}°, совпадение {score:.2f}; "
        f"{round(tris_in / 1000)} → {round(tris_out / 1000)} тыс. треугольников, "
        f"{round(len(segs) / 1000)} тыс. рёбер (швов стен убрано {seams}), скрытых стыков {internal}, "
        f"model.glb {kb(len(glb))} → {kb(packed)}, высота {meta['height']}"
    )
    print("  по материалам (тыс. треугольников): " + ", ".join(f"{m} {round(c / 1000, 1)}" for m, c in sorted(stat.items(), key=lambda kv: -kv[1])))


if __name__ == "__main__":
    main()
