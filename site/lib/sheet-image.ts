/**
 * Параметры картинок листов в карусели — общие для SheetGallery и для прогрева
 * на главной (ModelPreload): адреса должны совпадать, чтобы сработал кэш.
 */
/* Ширина листа — от высоты окна (SheetGallery.module.css): на низких окнах он 120–360 px, на больших — до 850.
   420 на низких — чтобы при масштабе Windows 150 % хватало картинки в 640 px, а не 1080 (мельче не берём:
   эта же картинка летит в центр, пока грузится полный лист). */
export const CAROUSEL_SIZES =
  "(max-width: 640px) 85vw, (min-width: 2000px) and (min-height: 1200px) 860px, (min-width: 761px) and (max-height: 840px) 420px, 440px";
export const GRID_SIZES = "(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 360px";
/** Сколько первых листов карусели грузится сразу (они видны при переходе на страницу). */
export const EAGER_SLIDES = 4;
/** Сколько листов и рендеров лента показывает сразу после перехода (все, что помещаются в окно, с запасом);
    остальные ставятся следом (lib/gradual.ts). На низком окне лист узкий — их помещается восемь.
    Листы с 10-го и дальше въезда не играют (SheetGallery.module.css). */
export const FIRST_SLIDES = 12;
/** То же на телефоне: в окне один лист и край второго; остальные ставятся, как только палец лёг на ленту.
    С 7-го листа въезда там нет (SheetGallery.module.css). */
export const FIRST_SLIDES_PHONE = 6;
/** SVG (заглушки) отдаём как есть — оптимизатор картинок их не обрабатывает. */
export const isUnoptimized = (src: string) => src.endsWith(".svg");

/**
 * Полный размер листа — заранее, по наведению/фокусу на миниатюру: к нажатию файл
 * уже в кэше, и декодирование (вне главного потока) успевает до конца перелёта.
 * Живёт здесь (не в SheetViewer), чтобы ленте не нужен был весь код просмотра.
 */
const warmed = new Map<string, Promise<void>>();
export function warmSheet(src: string) {
  let ready = warmed.get(src);
  if (!ready) {
    const img = new window.Image();
    img.decoding = "async";
    img.src = src;
    ready = img.decode().catch(() => void warmed.delete(src));
    warmed.set(src, ready);
  }
  return ready;
}

/** Столько курсор должен простоять на миниатюре, чтобы полный файл начал качаться, мс. */
const DWELL = 120;
/**
 * Обработчики миниатюры: полный размер — заранее, но только если на ней остановились. Когда лента едет
 * под курсором, миниатюры проходят под ним одна за другой, и каждая начинала качать и раскодировать свой
 * исходник (рендеры — по 2–5 МБ).
 */
export function warmOnHover(src: string) {
  let timer = 0;
  return {
    // Палец только листает ленту — исходник качается, когда лист открыли (SheetViewer)
    onPointerEnter: (e: { pointerType: string }) => {
      clearTimeout(timer);
      if (e.pointerType === "touch") return;
      timer = window.setTimeout(() => warmSheet(src), DWELL);
    },
    onPointerLeave: () => clearTimeout(timer),
    onPointerDown: (e: { pointerType: string }) => {
      if (e.pointerType !== "touch") warmSheet(src);
    },
    onFocus: () => warmSheet(src),
  };
}
