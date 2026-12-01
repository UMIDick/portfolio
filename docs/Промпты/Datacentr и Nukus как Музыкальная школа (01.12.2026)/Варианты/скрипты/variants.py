"""Варианты значков. Запуск: python variants.py <папка pkl> <папка вывода> [имена вариантов]"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import make_icons as M

NUKUS_TITLE = "ЖИЛОЙ КОМПЛЕКС NUKUS"
DC_TITLE = "ЦЕНТР ОБРАБОТКИ ДАННЫХ"


def nukus(name, pkl, **kw):
    cfg = dict(
        name=name, slug="nukus", title=NUKUS_TITLE, pkl=pkl, unit=0.01,
        walls=["sa_ht_wall", "sa_ht_concrete"],
        lines={"sa_o_glass": 2.0, "sa_cr_stairs": 1.5},
        box=(-300, -400, 3900, 2900),
        thin_m=0.13, grow_thick=1.0, grow_thin=0.4,
    )
    cfg.update(kw)
    return cfg


# ---- Datacentr: кассеты по периметру (слой «02» нашего Datacentr.dwg) ----

K10_SHIFT = (110655, 109078)  # K-10 (Datacentr.dwg) -> координаты плана заказчика: совпадение осей 01–12, A–M


def cassettes_hook(pl, d, cfg):
    """Кассеты: прямоугольники/линии слоя 02 листа K-10 длиной ≥ 300 мм -> их осевые отрезки (вдоль фасада)."""
    segs = []
    k10 = M.load(Path(cfg["pkl"]).with_name("k10.pkl"))
    sx, sy = K10_SHIFT
    for t, fill, pts in k10.get("02", []):
        if not M.in_box(pts, K10_BOX):
            continue
        xs = [x + sx for x, _ in pts]
        ys = [y + sy for _, y in pts]
        w, h = max(xs) - min(xs), max(ys) - min(ys)
        if max(w, h) < 300 or min(w, h) > 120:
            continue
        if w >= h:
            y = (min(ys) + max(ys)) / 2
            segs.append(((min(xs), y), (max(xs), y)))
        else:
            x = (min(xs) + max(xs)) / 2
            segs.append(((x, min(ys)), (x, max(ys))))
    cfg["_cassettes"] = segs


def cassettes_draw(dr, T, sc, cfg):
    segs = cfg.get("_cassettes", [])
    if not segs:
        return
    # центр здания — для направления «наружу»
    allp = [p for s in segs for p in s]
    cx = sum(x for x, _ in allp) / len(allp)
    cy = sum(y for _, y in allp) / len(allp)
    off = M.S(cfg.get("cas_offset", 7.0))
    gap = M.S(cfg.get("cas_gap", 1.6))
    w = max(1, M.S(cfg.get("cas_w", 2.6)))
    seen = set()
    for a, b in segs:
        (ax, ay), (bx, by) = T([a, b])
        key = (round(ax / 4), round(ay / 4), round(bx / 4), round(by / 4))
        if key in seen:
            continue
        seen.add(key)
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy)
        if L < 2 * gap + 2:
            continue
        ux, uy = dx / L, dy / L
        nx, ny = -uy, ux
        (ccx, ccy), = T([(cx, cy)])
        mx, my = (ax + bx) / 2, (ay + by) / 2
        if (mx - ccx) * nx + (my - ccy) * ny < 0:
            nx, ny = -nx, -ny
        a2 = (ax + ux * gap + nx * off, ay + uy * gap + ny * off)
        b2 = (bx - ux * gap + nx * off, by - uy * gap + ny * off)
        dr.line([a2, b2], fill=255, width=w)


GP_ROT = -51.75  # оси генплана 0004 повёрнуты на 51,75°
GP_BLD = (22785, 66235, -81299, -34999)  # оси 12…01 и M…A в повёрнутой системе (шаги совпали с планом 0032)


def _gp_r(x, y):
    a = math.radians(GP_ROT)
    return x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)


def _gp_inside(pts, m):
    x0, x1, y0, y1 = GP_BLD
    for x, y in pts:
        u, v = _gp_r(x, y)
        if not (x0 + m <= u <= x1 - m and y0 + m <= v <= y1 - m):
            return False
    return True


def genplan_hook(pl, d, cfg):
    """Генплан: стены внутри здания (отступ 1,5 м от крайних осей) — тонкие, по краю здания и ограждение — толстые;
    края площадок, пандус и подпорная стенка (A-FLOR-OTLN) вне здания — тонкие."""
    keep, inner = [], []
    for g in pl.thick:
        try:
            c = M.Polygon(g[0]).representative_point()
            ctr = [(c.x, c.y)]
        except Exception:
            ctr = g[0]
        (inner if _gp_inside(ctr, 1500) else keep).append(g)
    pl.thick = keep
    # контурные линии стен (A-WALL) — только вне здания: ограждение участка, КПП
    inb = [p for p in pl.thick_lines if all(_gp_inside([q], 1500) for q in p)]
    pl.thick_lines = [p for p in pl.thick_lines if not all(_gp_inside([q], 1500) for q in p)]
    pl.lines += [(p, 1.8) for p in inb]
    # внутренние стены — осевой линией (длинная ось описанного прямоугольника), как перегородки на образце
    for g in inner:
        p = M.Polygon(g[0])
        r = p.minimum_rotated_rectangle
        xy = list(r.exterior.coords)[:4]
        if r.area and p.area / r.area >= 0.6:
            s1, s2 = M.math.dist(xy[0], xy[1]), M.math.dist(xy[1], xy[2])
            if s1 >= s2:
                a = ((xy[1][0] + xy[2][0]) / 2, (xy[1][1] + xy[2][1]) / 2)
                b = ((xy[3][0] + xy[0][0]) / 2, (xy[3][1] + xy[0][1]) / 2)
            else:
                a = ((xy[0][0] + xy[1][0]) / 2, (xy[0][1] + xy[1][1]) / 2)
                b = ((xy[2][0] + xy[3][0]) / 2, (xy[2][1] + xy[3][1]) / 2)
            pl.lines.append(([a, b], 2.2))
        else:
            pl.lines.append((list(p.exterior.coords), 1.6))
    for t, fill, pts in d.get("A-FLOR-OTLN", []):
        if fill or len(pts) < 2 or not M.in_box(pts, cfg["box"]):
            continue
        if any(_gp_inside([p], -1500) for p in pts):
            continue
        pl.lines.append((pts, 1.4))


K10_BOX = (-119827, -158367, -66563, -101655)  # видовой экран листа K-10 в Datacentr.dwg

VARIANTS = {
    # ---------------- Nukus ----------------
    "nukus-a": nukus("nukus-a", "n1424.pkl"),
    "nukus-b": nukus("nukus-b", "n25.pkl", lines={"sa_o_glass": 2.0, "sa_cr_stairs": 1.5, "sa_st_beam": 2.0, "sa_elev_07": 2.0}),
    "nukus-v4": nukus("nukus-v4", "n04.pkl"),
    # ---------------- Datacentr ----------------
    "datacentr-a": dict(
        name="datacentr-a", slug="datacentr", title=DC_TITLE, pkl="0032.pkl", unit=0.001,
        walls=["A-WALL-PATT", "C-COLS"],
        lines={"A-GLAZ": 1.6, "A-FLOR-STRS": 1.3},
        box=(-6500, -48500, 43500, 5500), thin_m=0.13, grow_thick=1.8, grow_thin=0.6,
        hook=cassettes_hook, extra_hook=cassettes_draw, cas_offset=10.0, cas_gap=1.8, cas_w=3.4,
        plan_wh=(740, 650),
    ),
    "datacentr-v": dict(
        name="datacentr-v", slug="datacentr", title=DC_TITLE, pkl="0036.pkl", unit=0.001,
        walls=["A-WALL-PATT", "C-COLS"],
        lines={"A-GLAZ": 1.6, "A-FLOR-STRS": 1.3},
        box=(-6000, -47000, 43000, 5000), thin_m=0.13, grow_thick=1.8, grow_thin=0.6,
    ),
    "datacentr-b": dict(
        name="datacentr-b", slug="datacentr", title=DC_TITLE, pkl="0004.pkl", unit=0.001,
        walls=["A-WALL-PATT", "C-COLS"], wall_lines=["A-WALL"], wall_line_w=1.0,
        lines={},
        box=(25000, -50000, 125000, 50000), thin_m=0.13, grow_thick=1.5, grow_thin=0.5,
        rotate=128.25, hook=genplan_hook,
    ),
}


if __name__ == "__main__":
    src = Path(sys.argv[1])
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    names = sys.argv[3:] or list(VARIANTS)
    for n in names:
        cfg = dict(VARIANTS[n])
        cfg["pkl"] = src / cfg["pkl"]
        M.render(cfg, out)
