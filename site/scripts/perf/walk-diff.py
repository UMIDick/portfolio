"""Сравнить снимки прогулки по точкам: python walk-diff.py <до> <после> [порог=12]. Нужны numpy и opencv-python-headless."""
import sys, glob, os
import numpy as np, cv2
a, b = sys.argv[1:3]
T = int(sys.argv[3]) if len(sys.argv) > 3 else 12
rd = lambda f: cv2.imdecode(np.fromfile(f, np.uint8), cv2.IMREAD_COLOR).astype(np.int16)
rows = []
for f in sorted(glob.glob(os.path.join(a, "*.png"))):
    g = os.path.join(b, os.path.basename(f))
    if not os.path.exists(g):
        print("нет", g); continue
    x, y = rd(f), rd(g)
    if x.shape != y.shape:
        y = cv2.resize(y.astype(np.uint8), (x.shape[1], x.shape[0]), interpolation=cv2.INTER_AREA).astype(np.int16)
    d = np.abs(x - y).max(axis=2)
    rows.append((os.path.basename(f)[:-4], d.mean(), int(d.max()), 100 * (d > T).mean(), x.mean()))
rows.sort(key=lambda r: -r[3])
print(f"снимков {len(rows)}; среднее отличие {np.mean([r[1] for r in rows]):.3f} из 255; точек с отличием > {T}: в среднем {np.mean([r[3] for r in rows]):.3f} %")
for r in rows[:8]:
    print(f"  {r[0]:<16} среднее {r[1]:.3f}  наибольшее {r[2]:>3}  точек > {T}: {r[3]:.3f} %  яркость {r[4]:.0f}")
