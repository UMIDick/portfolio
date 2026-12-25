import { isBusy } from "./idle";

/**
 * Замок экранов на время перехода между страницами.
 *
 * View Transition документа пересчитывает вид ВСЕЙ страницы трижды: перед снимком старой, на новой
 * и ещё раз в самом конце (700–850 элементов, по 70–100 мс на медленном процессоре; больше половины —
 * чёрточки букв обложки, которой в это время не видно). Поэтому всё, что вне окна, на время перехода
 * закрывается `content-visibility: hidden`: браузер считает только то, что видно. Высота закрытых
 * экранов — прежняя, ничего не сдвигается. После перехода экраны открываются по одному, по кадру;
 * начал листать раньше — сразу все.
 *
 * Старую страницу закрывает lockOld (стили на самих элементах), новую — lockNew (отметка на <html>,
 * правила в globals.css): её разметки в этот момент ещё нет.
 */
const heights = new Map<string, number>();
// Размер корня, а не окна: на телефоне высота окна меняется, когда прячется адресная строка, и запомненная
// высота «Резюме» не находилась
const key = (id: string) => `${id} ${document.documentElement.clientWidth}×${document.documentElement.clientHeight}`;

let gen = 0;
let opened: Promise<void> = Promise.resolve();
let done = () => {};

/** Все экраны текущей страницы открыты (замка нет или он уже снят). */
export const whenUnlocked = () => opened;

/** Перед снимком старой страницы: всё, что вне окна, закрыть. Возвращает номер перехода — для unlock. */
export function lockOld() {
  gen++;
  const w = window.innerWidth;
  const h = window.innerHeight;
  // Недоигранный прогрев видеокарты (GpuWarmup) уходит вместе со страницей — и он 90–300 элементов
  for (const el of document.querySelectorAll<HTMLElement>(".gpu-warm")) el.style.contentVisibility = "hidden";
  // Сначала все замеры, потом все записи — раскладка считается один раз
  const parts = Array.from(document.querySelectorAll<HTMLElement>("[data-screen], [data-sheets-panel] li")).map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (const { el, r } of parts) {
    if (el.id && el.hasAttribute("data-screen")) heights.set(key(el.id), r.height);
    // Соседний экран заходит в окно на доли пикселя (подгонка «Резюме» под высоту) — это не «виден»
    if (r.bottom > 1 && r.top < h - 1 && r.right > 1 && r.left < w - 1) continue;
    el.style.height = `${r.height}px`;
    el.style.contentVisibility = "hidden";
  }
  // Ссылка, по которой нажали, исчезнет вместе с фокусом: снятие фокуса внутри removeChild — ещё один
  // полный пересчёт. Снимаем заранее, он войдёт в общий
  (document.activeElement as HTMLElement | null)?.blur?.();
  return gen;
}

/** До появления новой страницы: какие её экраны закрыты с самого начала (правила — в globals.css). */
export function lockNew(kind: "home" | "project") {
  const html = document.documentElement;
  html.dataset.vtLock = kind;
  // «Резюме» стоит выше «Проектов»: закрывать его можно, только если известна его высота, иначе после
  // открытия раздел «Проекты» уехал бы
  const known = heights.get(key("resume"));
  html.toggleAttribute("data-vt-resume", kind === "home" && known !== undefined);
  if (known !== undefined) html.style.setProperty("--vt-resume-h", `${known}px`);
  done();
  opened = new Promise((r) => (done = r));
}

/** Чем посетитель начинает листать: дальше ждать нельзя, открываем всё сразу. */
const SCROLL = ["wheel", "touchmove", "keydown", "scroll"] as const;
/** Сколько элементов открывается за один раз (на медленном процессоре это ~8 мс). */
const PORTION = 72;

/** Переход доиграл: открыть экраны по одному, начиная с соседнего снизу. */
export function unlock(my: number) {
  // Начался следующий переход — откроет он
  if (my !== gen) return;
  const html = document.documentElement;
  const shown: HTMLElement[] = [];
  const open = (el: HTMLElement) => {
    el.style.contentVisibility = "visible";
    shown.push(el);
  };
  const screens = Array.from(document.querySelectorAll<HTMLElement>("[data-screen]"));
  // Крупные экраны (обложка, резюме) — ещё и по частям: сначала сам экран, потом его блоки
  const steps: HTMLElement[][] = screens.reverse().map((s) => [s]);
  let size = PORTION;
  for (const el of document.querySelectorAll<HTMLElement>("[data-vt-part]")) {
    const n = el.getElementsByTagName("*").length + 1;
    if (size + n > PORTION) steps.push([]), (size = 0);
    steps.at(-1)!.push(el);
    size += n;
  }

  const finish = () => {
    for (const t of SCROLL) window.removeEventListener(t, all, true);
    document.removeEventListener("click", onAnchor, true);
    delete html.dataset.vtLock;
    html.removeAttribute("data-vt-resume");
    // Дальше действуют обычные правила (на телефоне у экранов главной — content-visibility: auto)
    for (const el of shown) el.style.contentVisibility = "";
    done();
  };
  const all = () => {
    if (my !== gen) return stop();
    steps.splice(0).flat().forEach(open);
    finish();
  };
  const stop = () => {
    for (const t of SCROLL) window.removeEventListener(t, all, true);
    document.removeEventListener("click", onAnchor, true);
  };
  const onAnchor = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.('a[href^="#"]')) all();
  };
  for (const t of SCROLL) window.addEventListener(t, all, { capture: true, passive: true });
  document.addEventListener("click", onAnchor, true);

  const next = () => {
    if (my !== gen) return stop();
    if (!steps.length) return;
    if (isBusy()) return void setTimeout(next, 60);
    steps.shift()!.forEach(open);
    if (steps.length) requestAnimationFrame(() => requestAnimationFrame(next));
    else finish();
  };
  requestAnimationFrame(() => requestAnimationFrame(next));
}

/**
 * То же под окном на весь экран (просмотр листа, 3D-макет): showModal() и close() меняют доступность
 * всей страницы под окном, и браузер пересчитывает её целиком (370–460 элементов). Всё, что вне окна,
 * на это время закрыто. Возвращает функцию «открыть обратно» — по частям, по кадру; звать после close().
 */
export function coverPage(dialog: HTMLElement) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const shut = Array.from(document.querySelectorAll<HTMLElement>("[data-screen], [data-screen] li"))
    .filter((el) => !el.contains(dialog) && el.style.contentVisibility !== "hidden")
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.height > 0 && (r.bottom <= 1 || r.top >= h - 1 || r.right <= 1 || r.left >= w - 1));
  for (const { el, r } of shut) {
    el.style.height = `${r.height}px`;
    el.style.contentVisibility = "hidden";
  }
  let left = shut.map(({ el }) => el).reverse();
  const open = (n: number) => {
    for (const el of left.splice(0, n)) el.style.height = el.style.contentVisibility = "";
  };
  return () => {
    const all = () => {
      for (const t of SCROLL) window.removeEventListener(t, all, true);
      open(left.length);
    };
    for (const t of SCROLL) window.addEventListener(t, all, { capture: true, passive: true });
    const next = () => {
      if (!left.length) return all();
      open(12);
      requestAnimationFrame(() => requestAnimationFrame(next));
    };
    requestAnimationFrame(() => requestAnimationFrame(next));
  };
}
