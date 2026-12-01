/**
 * Модель контента сайта.
 *
 * Сейчас данные лежат в `content/*.json`. Когда появится админка и backend,
 * эти же типы станут контрактом API: страницы работают только через
 * функции из `lib/content.ts` и не знают, откуда приходят данные.
 */

export interface Education {
  degree: string;
  university: string;
  gpa?: string;
}

export interface Experience {
  role: string;
  company: string;
  /** Срок, например «сен–ноя 2026». */
  period?: string;
  /** Что делал по проектам: «Datacentr» — «кассеты АКП, раскрой…». */
  projects?: { name: string; text: string }[];
  /** Стажировка — показывается ниже основного опыта, компактно. */
  intern?: boolean;
}

export interface Tool {
  name: string;
  /** Уровень владения, 1–5 — закрашенные точки на карточке. */
  level: number;
  /** Для каких задач используется; если есть — карточка раскрывается по клику. */
  description?: string;
}

export interface Language {
  name: string;
  level: string;
}

export interface Contacts {
  telegram: { handle: string; url: string };
  email: string;
}

export interface Resume {
  name: string;
  /** Специализация — подзаголовок под именем. */
  tagline: string;
  /** Чем занимаюсь и город — строка под специализацией. */
  summary?: string;
  education: Education;
  experience: Experience[];
  tools: Tool[];
  /** Примечание под инструментами, например «Знаком с BIM». */
  toolsNote?: string;
  languages: Language[];
}

export interface Site {
  /** Заголовок вкладки и og:title. */
  title: string;
  description: string;
  /** Год в подписи «© 2026 …». */
  year: number;
  resume: Resume;
  contacts: Contacts;
  /** Тексты блока «Проекты» на главной; группы карточек — в этом порядке. */
  projectsIntro: { heading: string; lead: string; groups?: ProjectGroup[] };
}

/** Группа карточек на главной («Проектирование», «Интерьер»); проект попадает в неё по полю `group`. */
export interface ProjectGroup {
  id: string;
  title: string;
}

export interface Sheet {
  /** Номер листа в комплекте (сквозная нумерация по ТЗ). */
  number: number;
  title: string;
  /** Путь к изображению листа (А3, альбомная). */
  src: string;
  width: number;
  height: number;
}

export interface Project {
  slug: string;
  title: string;
  /** Короткая подпись типа объекта, например «Жилой интерьер». */
  kind: string;
  /** Группа на главной — `id` из `projectsIntro.groups` в site.json. */
  group?: string;
  description: string;
  /** Иконки-обложки в двух темах (квадратные). */
  icon: { dark: string; light: string };
  /** Презентационный лист проекта (А3, альбомная) — показывается в начале страницы. */
  cover?: { src: string; width: number; height: number };
  /** Цвета карточки/страницы проекта из палитры обложки. */
  palette: { bg: string; ink: string };
  /** Диапазон номеров листов, как в ТЗ заказчика (у кейсов без листов — нет). */
  sheetRange?: [number, number];
  /** Чертежи ещё не готовы: лента листов размыта и не открывается, поверх — «still under construction». */
  underConstruction?: boolean;
  /** Не показывать на главной и не ставить соседом видимым проектам; страница открывается по ссылке. */
  hidden?: boolean;
  sheets: Sheet[];
  /** Страница-лонгрид вместо 3D-макета и ленты листов — из `content/cases/<slug>.json`. */
  case?: ProjectCase;
}

/** Кадр кейса: номер `frame` из `_portfolio/кадры`, файл и размер пишет `npm run frames`. */
export interface CaseImage {
  frame: string;
  src: string;
  width: number;
  height: number;
  caption: string;
  /** Обрезка при подготовке: доли кадра [x0, y0, x1, y1]. */
  crop?: [number, number, number, number];
  /** Длинная сторона файла, px (по умолчанию 3000; у героя 2560). */
  max?: number;
  /** Одиночный кадр в ряду — не во всю ширину. */
  narrow?: boolean;
}

/** Пара «до / после» — ползунок; файлы одного размера (по «после»). */
export interface CaseCompare {
  before: CaseImage;
  after: CaseImage;
  caption: string;
  narrow?: boolean;
}

export type CaseFigure = CaseImage | CaseCompare;

export interface CaseChapter {
  /** Вместо номера главы, например «Сейчас». */
  label?: string;
  /** Тезис-заголовок. */
  title: string;
  context?: string;
  challenge?: string;
  did?: string;
  result?: string;
  /** Простой абзац — у глав без разбора «контекст / трудность / результат». */
  text?: string;
  /** Ряды кадров: в ряду кадры одной высоты, вместе — во всю ширину. */
  rows: CaseFigure[][];
}

export interface ProjectCase {
  kicker: string;
  /** «Коротко» — абзац под заголовком. */
  lead: string;
  hero: CaseImage;
  meta: { label: string; value: string }[];
  numbers: { value: string; label: string }[];
  chapters: CaseChapter[];
  scope?: { items: string[]; rows?: CaseFigure[][] };
  timeline?: { when: string; what: string }[];
  lessons: { title: string; text: string }[];
  /** Пометка внизу: «Рабочий проект. Показаны фрагменты моей работы…». */
  note?: string;
}
