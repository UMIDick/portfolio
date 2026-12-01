# Этап 3 · Шаг 7 — доски на сайт и в PDF-портфолио (итог)

01.12.2026, ноутбук ARASCETA. Эстафета 54, последний шаг эстафеты.

## Что сделано
- **Сайт.** Доски шага 6 подключены к кейсам Datacentr (7) и Nukus towers (6):
  - блок **«Доски проекта · N досок А3»** в конце кейса (после «Чему научился», перед соседями) — та же стеклянная
    панель и лента `SheetGallery`, что у квартиры и школы; по нажатию — просмотр «Доска NN · название», 1/7…;
  - в шапке кейса — ссылка «Доски проекта · 7 досок А3 ↓» (`#boards`);
  - `cover.jpg` (доска 01, 2560 × 1810) — в поле `cover` и в превью ссылки (Open Graph); герой страницы прежний;
  - значки dark/light и `plate.png` — из досок (рисунок тот же). Главная: 4 карточки — одна семья (рамка, шапка, линия
    в цвет проекта); значки квартиры и школы не трогал.
- **Скрипт** `site/scripts/make-boards.py` (`npm run boards`): из `projects/<Проект>/_portfolio/доски/` кладёт доски
  в `site/public/projects/<slug>/sheets/NN.jpg` (5,6 МБ на оба), пишет `content/sheets/<slug>.json`, копирует cover, plate, значки.
- **PDF-портфолио** — 20 стр.: обложка → «Кто я» → Datacentr, доски 01–07 (стр. 3–9) → Nukus, доски 01–06 (10–15) →
  квартира (16–17) → школа (18–19) → резюме (20). Доска = целая страница A3 без подвала.
  `portfolio\cv\Umid_Shamsiddinov_Portfolio_2026-12-01.pdf` — 14,7 МБ; `…_light.pdf` — 7,6 МБ (доски 2183 px, текст читается).
  Прежние PDF шага 4 (то же имя и дата) — в `portfolio\cv\_прежние\` с пометкой «(шаг 4, текстовые кейсы)».
- Исправлена ошибка скрипта PDF: картинки с одинаковым именем из разных папок (`datacentr/sheets/01.jpg` и
  `nukus/sheets/01.jpg`) перезаписывали друг друга — теперь в имени две папки.
- `npm run build` — без ошибок; `next start -p 3001` запущен. Альбом — `Итоги\Step 07 — фото\` (10 снимков), PDF — файлами в Telegram.

## Решения (7, все ★ А, в `Эстафета 54 — решения.jsonl`)
Доски в конце кейса + ссылка из шапки · cover = доска 01 (и превью ссылки), герой прежний · значки из досок, квартира и школа
без изменений · в PDF доска = страница, 20 стр. · доски в PDF картинкой (не вектор) · копия прежних PDF · лёгкая — доски 2183 px.

## Файлы
- `site/components/CasePage.tsx` + `.module.css` (блок досок, ссылка), `app/projects/[slug]/page.tsx` (панель, `.boardsPanel`
  в `page.module.css`, OG), `components/SheetGallery.tsx` (`noun`), `content/projects.json` (cover), `content/sheets/{datacentr,nukus}.json`,
  `public/projects/{datacentr,nukus}/{sheets/*.jpg,cover.jpg,plate.png}`, `public/icons/{datacentr,nukus}-*.png`.
- `site/scripts/make-boards.py`, `site/scripts/make-portfolio-pdf.py` (`board_page`, `--text-cases`, `board_k`).
- `site/README.md`, `portfolio/CLAUDE.md` — описание досок.

## Шагу 8 знать, не сломать
- Пересобрали доску в Illustrator → `npm run boards` → `npm run build` → PDF заново (`python site/scripts/make-portfolio-pdf.py`).
- Ширина доски в ленте на десктопе считается от высоты ленты: у панели досок высота задана (`.boardsPanel`) — без неё доски
  схлопываются в ноль.
- `npm run icons:cases` перезапишет значки из досок старыми — после него снова `npm run boards`.
- В PDF больше нет «Чему научился» и хронологии кейсов (они на сайте); вернуть текстовые страницы — `--text-cases`.
- .ai и `_кадры` в git не класть.
- Эстафета 54 закончена на шаге 7; шаг 8 «Проверка и публикация» — отдельным запуском.
