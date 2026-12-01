# Этап 3 · Шаг 3 — главная и резюме (итог)

Шаг делали три чата подряд (60768cd4 → eb97045d → 1b016f72), закончил чат шага 4 (bdcba8b7), 01.12.2026.

## Что сделано
- **Шапка сайта** (`site/content/site.json`): «Умид Шамсиддинов — архитектор-проектировщик и дизайнер интерьеров»,
  подзаголовок «Рабочая документация в AutoCAD и Revit · дизайн интерьера в 3ds Max и Corona. Ташкент.»
- **Группы на главной**: «Проектирование» (Datacentr, Nukus towers, Музыкальная школа) и «Интерьер» (квартира) —
  поле `group` в `projects.json`, список групп — `projectsIntro.groups` в `site.json` (тип `ProjectGroup` в `lib/types.ts`).
  Группы стоят рядом (3 + 1 карточка, ширина у всех одна — 246 px), каскад появления — по группам
  (`ProjectCards.tsx`, `ProjectCards.module.css`).
- **«Дом повышенной этажности»** — `hidden: true`: нет на главной и среди соседей, страница по прямой ссылке.
- **Резюме на сайте**: Archivista — инженер по фасадам (НВФ), сен–ноя 2026, строки по проектам Datacentr и Nukus;
  стажировки GEPARD и CORNER ниже, компактно (`intern`); навыки: AutoCAD + плагины, Revit 2026 (+ MCP), 3ds Max + Corona.
- **cv.html** — тот же опыт; чтобы лист влез в A4, «Языки» перенесены в правую колонку под «Образование».
  Новый PDF: `portfolio\cv\Umid_Shamsiddinov_CV_2026-12-01.pdf` (1 лист A4). Старый `Umid_Shamsiddinov_CV.pdf` и
  копия прежней вёрстки `cv-2026-09-23.html` оставлены.
- Проверено: `npm run build`, сервер `next start -p 3001`, `npm run check:nav`, переход «карточка → кейс Datacentr» и
  возврат, телефон. Скрипт снимков главной — `site/scripts/perf/home-shots.mjs` (`MOBILE=1 DPR=2` — телефон).

## Файлы
- Сайт: `site/app/page.tsx`, `site/components/ProjectCards.*`, `Resume.*`, `ToolCards.tsx`, `site/content/{site,projects}.json`, `site/lib/types.ts`.
- Фото отчёта: `Итоги\Step 03 — фото\` (10 шт., отправлены альбомом); PDF резюме — файлом в Telegram.

## Что знать дальше
- Новый проект на главную — поле `group` (`design` / `interior`), иначе карточка не попадёт ни в одну группу.
- Башню вернуть на главную — убрать `hidden` и дать ей `group`.
