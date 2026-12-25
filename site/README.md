# Портфолио — Умид Шамсиддинов (сайт)

Next.js 16 (App Router, React 19, TypeScript). Главная и страницы трёх проектов
пререндерятся статически, JS на клиенте — только интро-анимация и просмотрщик листов.

## Запуск

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # прод-сборка (включает проверку типов)
npm start        # запуск собранного сайта
```

Node.js 20+. Скрипты `npm run typecheck` и `npm run placeholders` — см. ниже.

## Структура

```
app/
  layout.tsx              метаданные сайта, подключение globals.css
  page.tsx                главная: Intro → Resume → ProjectCards → Contacts
  not-found.tsx           404
  projects/[slug]/        страница проекта (обложка, описание, сетка листов, соседние проекты)
components/
  Intro.tsx               обложка из плиток (клиентский компонент, слёт плиток из хаоса)
  Resume.tsx              резюме
  ProjectCards.tsx        три карточки-ссылки на проекты
  Contacts.tsx            карточки Telegram / Email
  SheetGallery.tsx        сетка листов + полноэкранный просмотр (<dialog>, стрелки, свайп, #sheet-N)
content/
  site.json               резюме, контакты, тексты главной
  projects.json           три проекта (без листов)
  sheets/<slug>.json      список листов каждого проекта
lib/
  types.ts                типы контента — контракт для будущего backend/админки
  content.ts              единственная точка чтения контента (сейчас — JSON с диска)
public/
  fonts/GOST_A.ttf        исходник шрифта GOST Type A (на сайт идёт app/fonts/GOST_A.woff2)
  icons/                  иконки проектов: PNG — исходники, на сайт идут WebP без потерь (npm run pack)
  projects/<slug>/sheets/ изображения листов А3
scripts/
  pack-assets.mjs         npm run pack — после новых макетов и значков: model.glb → .glbz, PNG → WebP без потерь
  build-static.mjs        сборка для публикации: out/ с адресами /h/<версия>/… и _headers
  prepare-publish.mjs     рабочая копия ветки publish = сборка без снятых проектов (см. «Публикация»)
  copy-walk.mjs           своя копия 3D-прогулки XONADON в public/ (в git её нет): правки движка, адрес с версией, public/c/walk.json
  walk/                   части этой копии: patches.mjs — места правок, tune.js — их код, bake.mjs → baked.json — посчитанное
                          один раз (нужен Chrome), headers.mjs — заголовки для статического сайта и сервера,
                          logo.mjs — логотип экрана загрузки одной картинкой (проверка — perf/logo-check.mjs)
  make-placeholders.mjs   генерирует листы-заглушки и content/sheets/*.json
  perf/                   профилировщик переходов: npm run perf (Chrome через CDP), perf:trace — трассировки в .perf/
                          perf:first — первый визит на чистом профиле (COLD=1), shaders.mjs — компиляции шейдеров
                         smooth.mjs / mobile.mjs / walk.mjs — длинные кадры по шагам: ноутбук (LAPTOP=1), телефон (MOBILE=1),
                         прогулка; TRACE=1 — причина каждого кадра дольше 33 мс. baseline.mjs — полный замер, медиана трёх
                         прогонов; cost.mjs — что работает в покое; weight.mjs — что качается; shots.mjs — эталонные снимки
                         и сравнение; serve-static.mjs — сервер статической сборки, как на Railway. Без окон: HEADLESS=1
                         прогулка отдельной страницей: walk-load.mjs (загрузка), walk-inside.mjs (движение), walk-shots.mjs +
                         walk-diff.py (вид «до / после»); на странице проекта: walk-check.mjs (поведение), walk-warm.mjs
                         (подготовка заранее и память)
                         site-check.mjs — целостность: ссылки, консоль, все чертежи и рендеры, ширина окна (BASE — и живой сайт)
```

## Контент и будущая админка

Страницы получают данные **только** через `lib/content.ts` (`getSite`, `getProjects`,
`getProject`). Функции асинхронные, поэтому переход на базу данных или API сводится
к замене их реализации; типы в `lib/types.ts` — готовый контракт.

Когда появится админка:

- вместо JSON читать из БД, изображения листов отдавать из хранилища;
- страницы сейчас статические (`generateStaticParams`, `dynamicParams = false`) —
  после правки контента вызывать `revalidatePath('/')` и `revalidatePath('/projects/<slug>')`
  либо перевести страницы на ISR (`export const revalidate = 60`);
- `dynamicParams` переключить в `true`, если проекты будут добавляться без пересборки.

## Реальные чертежи

Сейчас листы — SVG-заглушки, сгенерированные `npm run placeholders` (нумерация 2–25, 26–40,
41–50 по ТЗ, предварительная). Когда придут настоящие чертежи:

1. Положить файлы (JPG/PNG/WebP, А3 альбомная) в `public/projects/<slug>/sheets/`.
2. Обновить `content/sheets/<slug>.json`: `number`, `title`, `src`, `width`, `height`.
3. Удалить лишние SVG-заглушки.

Обложка проекта сейчас — тёмная иконка из `icon.dark`; отдельное поле под обложку
можно добавить в `Project`, когда заказчик её пришлёт.

## Настройки

- `SITE_URL` (см. `.env.example`) — публичный адрес для Open Graph; без него
  используется `http://localhost:3000`.
- Скорость интро — проп `speed` у `<Intro />` в `app/page.tsx` (по умолчанию 1).

## Публикация

Сайт — статичная сборка на Railway (сервис `umid-shamsiddinov`), файлы лежат в ветке `publish` на GitHub.

1. `node scripts/copy-walk.mjs` — копия прогулки в `public/` (её нет в git).
2. `SITE_URL=https://umid-shamsiddinov.up.railway.app node scripts/build-static.mjs` → `out/`.
3. `BASE=… HEADLESS=1 LAPTOP=1 node scripts/perf/site-check.mjs` (и `MOBILE=1`), `walk-check.mjs` — оба «всё прошло».
   Адрес — `node scripts/perf/serve-static.mjs out 3021`; телефон — с `NO_DIP=1` у сервера.
4. `node scripts/prepare-publish.mjs out <рабочая копия ветки publish>` → коммит → `git push` ветки `publish`.
5. `railway redeploy --service umid-shamsiddinov --commit <SHA> -y`. Без `--from-source`: он берёт `main`, старый сайт.
6. На живом сайте — те же проверки из пункта 3. Стало хуже — тот же `redeploy` с прошлым SHA.

Заголовки из `_headers` обязательны: год кэша для `/h/`, `/_next/static/`, `/assets/` и отдельный процесс для прогулки.

## Дизайн

Дизайн-система Nocturne: токены в `app/globals.css` (подмножество `../ds/styles.css`),
шрифт везде GOST Type A, заголовки не жирнее 500, цвета обложки — переменные `--cover-*`.
Анимации при прокрутке — `animation-timeline: view()` (в Firefox играют один раз при
загрузке); при `prefers-reduced-motion` анимации выключены, плитки интро появляются сразу.
