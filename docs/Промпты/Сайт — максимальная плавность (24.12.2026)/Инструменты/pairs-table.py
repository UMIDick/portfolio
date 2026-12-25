# Таблица «было → стало»: python -X utf8 pairs-table.py "<папка до>[;<ещё папка до>]" <папка после> [low|main] [--json файл]
# Прогулка своим процессом закрывает страницу — тогда у «входа» и «первых 10 секунд» берутся кадры внутри неё (inner).
import json, os, re, sys, statistics as st
args = sys.argv[1:]; out = None
if "--json" in args: i = args.index("--json"); out = args[i + 1]; del args[i:i + 2]
def load(dirs, gpu):
    r, order = {}, []
    for d in dirs.split(";"):
        for f in sorted(os.listdir(d)):
            m = re.match(r"^(ноутбук|телефон) (main|low) (первый|повторный) (.+) — (\d+)\.json$", f)
            if not m or m[2] != gpu: continue
            for s in json.load(open(os.path.join(d, f), encoding="utf8"))["steps"]:
                k = (m[1], s["name"]); src = s
                if s.get("inner") and re.search("вход|первые", s["name"]): src = s["inner"]
                if k not in r: order.append((m[4], k))
                r.setdefault(k, {}).setdefault(m[3], []).append((src["worst"][0] if src["worst"] else 0, src["over33"], s.get("firstRoom")))
    return r, [k for _, k in sorted(order, key=lambda x: {"1": 0, "2": 1}.get(x[0], 2))]
med = st.median_low; res = {}
for gpu in args[2:] or ["low", "main"]:
    A, _ = load(args[0], gpu); B, order = load(args[1], gpu)
    print(f"\n### Видеокарта {'встроенная' if gpu == 'low' else 'мощная'}. Худший кадр, мс (в скобках — сколько кадров дольше 33 мс), медиана: было → стало")
    for dev in ("ноутбук", "телефон"):
        print(f"\n| {dev} | первый заход | повторный заход |\n|---|---|---|")
        for k in order:
            if k[0] != dev: continue
            c = []
            for v in ("первый", "повторный"):
                a, b = A.get(k, {}).get(v), B.get(k, {}).get(v)
                f = lambda r: "—" if not r else f"{med([x[0] for x in r])} ({med([x[1] for x in r])})" + (f" · комната {med([x[2] for x in r]) / 1000:.1f} с" if r[0][2] else "")
                c.append(f"{f(a)} → {f(b)}")
                res[f"{gpu}|{dev}|{v}|{k[1]}"] = [med([x[0] for x in a]) if a else None, med([x[0] for x in b]) if b else None, a and a[0][2] and med([x[2] for x in a]), b and b[0][2] and med([x[2] for x in b])]
            print(f"| {k[1]} | {c[0]} | {c[1]} |")
if out: json.dump(res, open(out, "w", encoding="utf8"), ensure_ascii=False, indent=0)
