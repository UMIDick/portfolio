/**
 * Плавность на телефоне (эмуляция: 390×844, DPR 3, тач, CPU 4× — driver.mjs): интервалы между
 * кадрами на каждом шаге — интро, прокрутка пальцем, открытие проекта, лента листов, лист со
 * щипком, 3D-макет на весь экран, лента рендеров и рендер на весь экран, соседний проект, «Назад».
 * Прогулка — отдельно (walk.mjs). PART=1 — главная, проект и макет, PART=2 — рендеры, соседний проект и возврат
 * (заход прямо на страницу проекта); PART=fast — сразу к проекту, не дожидаясь прогрева (брать с COLD=1); без PART — всё подряд (≈1,5 мин).
 *   COLD=1 — первый визит; MW, MH, DPR, CPU — другой телефон; SLUG — первый проект;
 *   TRACE=1 — причина каждого длинного кадра, LOAF=1, ONLY, JSON — см. steps.mjs; HEADLESS=1 — без окна.
 * Сайт должен быть собран и запущен (BASE — адрес). Пишет .perf/mobile.json.
 */
process.env.MOBILE ??= "1"; // до загрузки driver.mjs — поэтому импорт ниже динамический
const { launch, sleep, MW, MH } = await import("./driver.mjs");
const { makeSteps } = await import("./steps.mjs");

const BASE = process.env.BASE ?? "http://localhost:3000";
const SLUG = process.env.SLUG ?? "nurafshon";
const d = await launch();
const { tap, swipe, pinch, twoFingerPan, rect, key, evaluate } = d;
const { step, load, visible, waitFor, finish } = await makeSteps(d, "mobile.json");
/** Листать пальцем, пока элемент не станет целиком виден: выше окна — листаем вверх (инерция прошлого
    свайпа могла его проскочить), ниже — вниз. */
const swipeTo = async (sel, max = 16) => {
  for (let i = 0; i < max; i++) {
    const r = await visible(sel);
    if (r) return r;
    const dir = await evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return b && b.top < 0 ? -1 : 1; })()`);
    await swipe(MW / 2, dir > 0 ? MH * 0.72 : MH * 0.28, 0, dir * -MH * 0.5);
    await sleep(300);
  }
  throw new Error("не долистал до " + sel);
};
const STRIP = 'ul[class*="RenderStrip"]';

const HOME = process.env.PART === "home"; // только главная, без открытия проекта
const PART = HOME || process.env.PART === "fast" ? 1 : Number(process.env.PART ?? 0);
if (PART !== 2) {
  await load("интро (загрузка)", BASE + "/", 3300);
  if (process.env.PART === "fast") {
    // Нетерпеливый посетитель: сразу листает к проектам и открывает первый — скрытый прогрев не успевает
    const card = await swipeTo(`a[href="/projects/${SLUG}"]`);
    await sleep(500);
    await step("открытие проекта: сразу, без прогрева", () => tap(card.x, card.y), 2000);
    await step("проект: листы и сборка макета", async () => {}, 4000, 4000);
    await finish();
    process.exit(0);
  }
  await sleep(1200);
  await step("прокрутка к резюме (свайп)", () => swipe(MW / 2, MH * 0.72, 0, -MH * 0.6), 1800);
  await step("прокрутка по резюме", async () => {
    for (let i = 0; i < 3; i++) await swipe(MW / 2, MH * 0.75, 0, -MH * 0.5, { fling: true }), await sleep(350);
  }, 500);
  await step("прокрутка до проектов", () => swipeTo(`a[href="/projects/${SLUG}"]`).then(() => {}), 1500);
  await sleep(600);
  if (HOME) await finish(), process.exit(0);

  const card = await visible(`a[href="/projects/${SLUG}"]`);
  await step("открытие проекта: переход", () => tap(card.x, card.y), 2000);
  await step("проект: листы и сборка макета", async () => {}, 5000, 5000);

  const track = await swipeTo('ul[class*="track"] li:nth-child(1) button');
  await step("листы: свайп по ленте", async () => {
    await swipe(MW * 0.8, track.y, -MW * 0.6, 0, { fling: true });
    await sleep(250);
    await swipe(MW * 0.8, track.y, -MW * 0.6, 0, { fling: true });
  }, 1000);
  await step("лист: открыть", async () => {
    const b = await evaluate(`(() => { const e = document.elementFromPoint(${MW / 2}, ${track.y})?.closest("button"); return !!e; })()`);
    if (!b) throw new Error("под пальцем нет листа");
    await tap(MW / 2, track.y);
  }, 1000);
  await step("лист: щипок (приближение)", () => pinch(MW / 2, MH / 2, 90, 320), 800);
  await step("лист: закрыть", () => key("Escape", "Escape", 27), 1000);

  // Макет за краем окна стоит и не достраивается — сначала вернуться к нему
  await swipeTo('div[class*="hit"]');
  await waitFor('div[class*="hit"][data-interactive]');
  await sleep(300);
  const hit = await rect('div[class*="hit"]');
  await step("макет: на весь экран", () => tap(hit.x, hit.y), 1300);
  await step("макет: щипок (приближение)", () => pinch(MW / 2, MH / 2, 100, 300), 800);
  await step("макет: панорама двумя пальцами", () => twoFingerPan(MW / 2, MH / 2, 120, -80, -60), 600);
  await step("макет: вращение пальцем", () => swipe(MW / 2, MH / 2, 140, 40, { fling: true }), 600);
  await step("макет: закрытие (нажатие)", () => tap(MW / 2, MH / 2), 2000);

  if (PART === 1) await finish(), process.exit(0);
} else {
  await d.navigate(BASE + "/projects/" + SLUG);
  await sleep(6000);
}

await step("прокрутка ко второму экрану", () => swipeTo(STRIP).then(() => {}), 600);
const s = await rect(STRIP);
await step("рендеры: свайп по ленте", async () => {
  for (let i = 0; i < 3; i++) await swipe(MW * 0.85, s.y, -MW * 0.7, 0, { fling: true }), await sleep(250);
}, 800);
await step("рендер: открыть", () => tap(MW / 2, s.y), 1200);
await step("рендер: свайп к следующему", () => swipe(MW * 0.8, MH / 2, -MW * 0.6, 0, { fling: true }), 900);
await step("рендер: закрыть", () => key("Escape", "Escape", 27), 1000);

await d.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
const next = await swipeTo('a[data-nav="proj-next"]');
await step("соседний проект: переход", () => tap(next.x, next.y), 2000);
await step("соседний: сборка макета", async () => {}, 4000, 4000);
console.log("  →", await evaluate("location.pathname"));
const back = await swipeTo('a[data-nav="proj-close"]', 8, -1);
await step("← Портфолио: разборка + переход", () => tap(back.x, back.y), 3500, 3500);
const card2 = await swipeTo('a[href="/projects/nukus"]');
await sleep(500);
await step("открытие другого проекта", () => tap(card2.x, card2.y), 2000);
await step("его сборка", async () => {}, 3500, 3500);
await step("«Назад» в браузере", () => evaluate("history.back(), 1"), 3000, 3000);
console.log("  →", await evaluate("location.pathname"));
await finish();
