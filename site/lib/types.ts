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
}

export interface Tool {
  name: string;
  /** Уровень владения, 1–5 — закрашенные точки на карточке. */
  level: number;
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
  /** Специализация и город — подзаголовок под именем. */
  tagline: string;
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
  /** Тексты блока «Проекты» на главной. */
  projectsIntro: {
    heading: string;
    /** Подзаголовок под «Рабочие чертежи»; нет — строки нет. */
    lead?: string;
    /** Порядок карточек на главной (слаги): первые три — верхний ряд «олимпийской» раскладки,
        остальные — нижний, в промежутках. Без поля — порядок projects.json (он же — соседи по кругу). */
    order?: string[];
  };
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

export interface Walk {
  title: string;
  /** Комнаты строкой под названием. */
  rooms: string;
  cover: string;
  /** Адрес копии прогулки в public/ (scripts/copy-walk.mjs). */
  href: string;
}

export interface Project {
  slug: string;
  title: string;
  /** Короткая подпись типа объекта, например «Жилой интерьер». */
  kind: string;
  description: string;
  /** Строка под описанием на странице проекта, например «Выполнено в рамках программы университета.» */
  note?: string;
  /** Иконки-обложки в двух темах (квадратные). */
  icon: { dark: string; light: string };
  /** Презентационный лист проекта (А3, альбомная) — показывается в начале страницы. */
  cover?: { src: string; width: number; height: number };
  /** Цвета карточки/страницы проекта из палитры обложки. */
  palette: { bg: string; ink: string };
  /** Диапазон номеров листов, как в ТЗ заказчика. */
  sheetRange: [number, number];
  /** Чертежи ещё не готовы: лента листов размыта и не открывается, поверх — «still under construction». */
  underConstruction?: boolean;
  /** Проект снят с сайта (нет на главной, у соседей и своей страницы), файлы остаются: вернуть — убрать поле. */
  hidden?: boolean;
  /** 3D-прогулка: на втором экране вместо планшета. */
  walk?: Walk;
  sheets: Sheet[];
  /** Рендеры для карусели под прогулкой (content/renders/<slug>.json). */
  renders: Sheet[];
}
