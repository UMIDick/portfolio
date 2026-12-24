/**
 * Очерёдность фоновой подготовки на главной: сначала прогрев видеокарты (GpuWarmup),
 * потом 3D-макеты (ModelPreload) — чтобы их шаги не попадали в один и тот же простой.
 */
const MAX_WAIT = 9000;

/** Сколько частей у страницы «вхолостую» (WarmPage): иконка с текстом, панель, листы, второй экран. */
export const WARM_STAGES = 4;

/** Через столько дней прогреть снова: браузер чистит кэш программ видеокарты, когда тот переполнен. */
const KEEP_DAYS = 14;
const MARK = "gpu-warm";
/** Прогрето этой сборкой сайта в этой версии браузера (обновился браузер — программы собираются заново). */
const mark = () => `${process.env.NEXT_PUBLIC_BUILD} ${navigator.userAgent.match(/(?:Chrome|Version|Firefox)\/\d+/)?.[0] ?? ""} ${devicePixelRatio}`;

/** Прошлый заход уже всё прогрел — программы лежат в кэше браузера, повторять незачем. */
export function isGpuWarm() {
  try {
    const [at, what] = JSON.parse(localStorage.getItem(MARK) ?? "[0]") as [number, string?];
    return what === mark() && Date.now() - at < KEEP_DAYS * 864e5;
  } catch {
    return false;
  }
}
export function rememberGpuWarm() {
  try {
    localStorage.setItem(MARK, JSON.stringify([Date.now(), mark()]));
  } catch {
    /* хранилище закрыто — прогреем и в следующий раз */
  }
}

let finish: () => void = () => {};
const done = new Promise<void>((resolve) => (finish = resolve));

/** Прогрев закончен, отменён или не нужен. */
export const gpuWarmDone = () => finish();

/** Ждёт конца прогрева, но не дольше MAX_WAIT от загрузки страницы. */
export const whenGpuWarm = () =>
  Promise.race([done, new Promise<void>((r) => setTimeout(r, Math.max(0, MAX_WAIT - performance.now())))]);
