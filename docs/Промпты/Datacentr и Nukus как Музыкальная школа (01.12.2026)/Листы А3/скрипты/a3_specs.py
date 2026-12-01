"""Состав и порядок листов А3. region — область без чужой рамки/штампа (доли листа), excludes — закрасить."""

DC_R = "C:/Claude/portfolio/projects/Datacentr/Revit/DC_Фасад_АКП — листы R-01…R-07 (перфорация по DWG, 12.11.2026).pdf"
DC_GP = "C:/Claude/portfolio/projects/Datacentr/Revit/Генплан/DC_Генплан — листы ГП-1…ГП-5 (12.11.2026).pdf"
DC_K = "C:/Claude/autocad/Отчеты/Datacentr/Покраска (17.11.2026)/PDF (19.11.2026)/1 Фасады A-D с марками U (K-02…K-05, A0) (19.11.2026).pdf"
DC_K10 = "C:/Claude/portfolio/projects/Datacentr/Презентации PDF/Datacentr - фасады и планы ACP (05.10.2026).pdf"
DC_K33 = "C:/Claude/portfolio/docs/Промпты/Datacentr и Nukus как Музыкальная школа (01.12.2026)/Варианты/листы/K-33 — печать из DWG 04.11.2026 (копия, 01.12.2026).pdf"
DC_CUT = "C:/Claude/autocad/Отчеты/Datacentr/Покраска (17.11.2026)/data/step9-nodup/pdf/Раскрой — без дублей (19.11.2026) - все 1376 чертежей.pdf"

NK = "C:/Claude/work/projects/Nukus towers — все файлы (26.11.2026)"
NK_RV = "C:/Claude/portfolio/docs/Промпты/Datacentr и Nukus как Музыкальная школа (01.12.2026)/Листы А3/источники"
NK_N01 = NK + "/04 Отчёты/2026-10-23 НВФ узел в Revit — где найти.pdf"
NK_N03 = NK + "/04 Отчёты/2026-10-28 НВФ — 5 узлов листа НВФ-03 (межэтажная система).pdf"
NK_N45 = NK + "/04 Отчёты/2026-10-26 НВФ — узлы, классическая система (НВФ-04, 05).pdf"
NK_INS = NK + "/04 Отчёты/2026-10-27 Раскладка утеплителя эт.5.pdf"
NK_P = NK + "/07 Пилот металлокассет (26.11.2026)/Чертежи"
NK_P1 = NK_P + "/П-1 Кассета угловая 400×400×1880/П-1 Кассета угловая 400×400×1880 — развёртка.pdf"
NK_P2 = NK_P + "/П-2 Кассета откосная П-образная 800×1880 (с вырезами у окна)/П-2 Кассета откосная П-образная 800×1880 (с вырезами у окна) — развёртка.pdf"
NK_P3 = NK_P + "/П-3 Планка внутреннего угла 1900, гиб 45°/П-3 Планка внутреннего угла 1900, гиб 45° — развёртка.pdf"
NK_PR = NK + "/08 Раскрой металлокассет (27.11.2026)/Раскрой — пилот металлокассет Nukus (27.11.2026) — листы П-1…П-3.pdf"

GP = dict(src=DC_GP, region=(0.008, 0.008, 0.992, 0.992), excludes=[(0.29, 0.865, 1, 1)])
K = dict(src=DC_K, region=(0.008, 0.008, 0.87, 0.992))
K10 = dict(src=DC_K10, region=(0.008, 0.008, 0.838, 0.992))
R = dict(src=DC_R, region=(0.03, 0.006, 0.994, 0.928))
CUT = dict(src=DC_CUT)
RV = dict(region=(0.04, 0.005, 0.995, 0.995), excludes=[(0.6, 0.88, 1, 1)])
P = dict(region=(0.005, 0.005, 0.995, 0.995), excludes=[(0.74, 0.87, 1, 1)])
# Central 05.11, листы 2–5 «Планы» (А3 альбомный) и 6 «Разрезы» (А1 книжный) — задача 3.
# Штамп А3 закрашивается; на листе 2 над штампом подпись «К-5 (6)» — её оставляем, линию штампа над ней снимаем.
NK_ALL = NK_RV + "/Nukus central 05.11 все листы.pdf"
PL = dict(src=NK_ALL, region=(0.05, 0.019, 0.986, 0.98), excludes=[(0.545, 0.796, 1, 0.7993), (0.545, 0.7993, 1, 1)])
PL2_EXCL = [(0.545, 0.7993, 0.905, 1), (0.945, 0.7993, 1, 1), (0.905, 0.809, 0.945, 1)]
SEC = dict(src=NK_ALL, region=(0.035, 0.005, 0.995, 0.995), excludes=[(0.675, 0.925, 1, 1)])

PROJECTS = [
    dict(slug="datacentr", project="Центр обработки данных, Ташкент", stage="Р", sheets=[
        dict(GP, id="GP-1", page=0, align=(0.5, 0.0), title="Генплан. Общие данные"),
        dict(GP, id="GP-2", page=1, title="Ситуационный план"),
        dict(GP, id="GP-3", page=2, title="Разбивочный план"),
        dict(GP, id="GP-4", page=3, title="План организации рельефа"),
        dict(GP, id="GP-5", page=4, title="План благоустройства"),
        dict(K, id="K-02", page=0, title="Фасад A. Раскладка кассет АКП, зоны покраски"),
        dict(K, id="K-03", page=1, title="Фасад B. Раскладка кассет АКП, зоны покраски"),
        dict(K, id="K-04", page=2, title="Фасад C. Раскладка кассет АКП, зоны покраски"),
        dict(K, id="K-05", page=3, title="Фасад D. Раскладка кассет АКП, зоны покраски"),
        dict(K10, id="K-10", page=4, title="План 1-го этажа. Раскладка кассет АКП"),
        dict(K10, id="K-11", page=5, title="План 2-го этажа. Раскладка кассет АКП"),
        dict(id="K-33", src=DC_K33, page=0, region=(0.005, 0.005, 0.814, 0.995), title="Узел жалюзи K-33"),
        dict(CUT, id="cut-1-W", page=0, title="Раскрой кассеты 1-W, 990×1490"),
        dict(CUT, id="cut-107-G", page=1021, title="Раскрой угловой кассеты 107-G"),
        dict(CUT, id="cut-210-W", page=1187, title="Раскрой фигурной кассеты 210-W"),
        dict(CUT, id="cut-76-W-P", page=988, title="Раскрой перфорированной кассеты 76-W"),
        dict(CUT, id="cut-7-G-U10", page=725, title="Раскрой кассеты 7-G с покраской U10"),
        dict(R, id="R-01", page=0, remove_art=[(0.126, 0.102, 0.192, 0.145)], title="Фасад A. Раскладка кассет АКП (модель Revit)"),
        dict(R, id="R-02", page=1, title="Фасад B. Раскладка кассет АКП (модель Revit)"),
        dict(R, id="R-03", page=2, title="Фасад C. Раскладка кассет АКП (модель Revit)"),
        dict(R, id="R-04", page=3, title="Фасад D. Раскладка кассет АКП (модель Revit)"),
        dict(R, id="R-05", page=4, clone=[(1211, 240, 1235, 274, 48)], title="Фасад из кассет АКП. 3D-виды"),
        dict(R, id="R-06", page=5, title="Ведомость кассет АКП"),
        dict(R, id="R-07", page=6, title="Ведомость откосов, сверка"),
    ]),
    dict(slug="nukus", project="Nukus Towers — навесной вентилируемый фасад", stage="Р", sheets=[
        dict(RV, id="33", src=NK_RV + "/33.pdf", page=0, title="3D-вид с юго-востока. Подсистема"),
        dict(RV, id="34", src=NK_RV + "/34.pdf", page=0, title="3D-вид с северо-запада. Подсистема"),
        dict(RV, id="35", src=NK_RV + "/35.pdf", page=0, title="3D-вид с юго-востока. Облицовка"),
        dict(RV, id="36", src=NK_RV + "/36.pdf", page=0, title="3D-вид с северо-запада. Облицовка"),
        dict(RV, id="37", src=NK_RV + "/37.pdf", page=0, title="Фрагмент эт. 4–5, угол ЮВ. Подсистема и облицовка"),
        dict(PL, id="PL-AJ", page=3, excludes=PL2_EXCL, strip=[(0.545, 0.79, 1, 1)], title="Планы по фасаду, оси A–J"),
        dict(PL, id="PL-14", page=4, title="Планы по фасаду, оси 1–4"),
        dict(PL, id="PL-JA", page=5, title="Планы по фасаду, оси J–A"),
        dict(PL, id="PL-41", page=6, title="Планы по фасаду, оси 4–1"),
        dict(SEC, id="SEC", page=7, title="Разрезы К-1…К-5 по фасаду"),
        dict(id="NVF-01", kind="image", src=NK_N01, page=3, title="Узлы НВФ-01"),
        dict(id="NVF-03-1", src=NK_N03, page=0, title="НВФ-03. Фрагмент плана 1С, угол ЮВ"),
        dict(id="NVF-03-2", src=NK_N03, page=1, title="НВФ-03. Фрагмент плана 2С, откос и пилон"),
        dict(id="NVF-03-3", src=NK_N03, page=2, title="НВФ-03. Узел 1С: пояс над окном"),
        dict(id="NVF-03-4", src=NK_N03, page=3, title="НВФ-03. Узел 2С: короб балкона"),
        dict(id="NVF-03-5", src=NK_N03, page=4, title="НВФ-03. Узел 3С: угловая колонна"),
        dict(id="NVF-04", src=NK_N45, page=0, region=(0, 0, 0.9, 0.94), title="НВФ-04. Узлы 1–3, классическая система"),
        dict(id="NVF-05", src=NK_N45, page=1, region=(0, 0, 0.9, 0.94), title="НВФ-05. Фрагменты плана, классическая система"),
        dict(id="INS-S", kind="stack", src=NK_INS, pages=[0, 1, 2], title="Раскладка утеплителя, эт. 5. Фасад S"),
        dict(id="INS-N", kind="stack", src=NK_INS, pages=[3, 4, 5], title="Раскладка утеплителя, эт. 5. Фасад N"),
        dict(id="INS-E", kind="stack", src=NK_INS, pages=[6, 7, 8], title="Раскладка утеплителя, эт. 5. Фасад E"),
        dict(id="INS-W", kind="stack", src=NK_INS, pages=[9, 10, 11], title="Раскладка утеплителя, эт. 5. Фасад W"),
        dict(id="INS-L1", kind="stack", src=NK_INS, pages=[12, 13, 14, 15, 16, 17], cols=2, title="Раскладка утеплителя, эт. 5. Откосы и лоджии, 1/2"),
        dict(id="INS-L2", kind="stack", src=NK_INS, pages=[18, 19, 20, 21, 22, 23], cols=2, title="Раскладка утеплителя, эт. 5. Откосы и лоджии, 2/2"),
        dict(P, id="P-1", src=NK_P1, page=0, title="Кассета угловая П-1, 400×400×1880"),
        dict(P, id="P-2", src=NK_P2, page=0, title="Кассета откосная П-2, 800×1880"),
        dict(P, id="P-3", src=NK_P3, page=0, title="Планка внутреннего угла П-3, 1900"),
        dict(id="P-1-R", src=NK_PR, page=0, title="Раскрой кассеты П-1"),
        dict(id="P-2-R", src=NK_PR, page=1, title="Раскрой кассеты П-2"),
        dict(id="P-3-R", src=NK_PR, page=2, title="Раскрой планки П-3"),
    ]),
]
