/**
 * Плавность глазами посетителя за компьютером: интервалы между кадрами на каждом шаге —
 * интро, экраны главной, открытие проекта (переход + сборка макета), макет на весь экран,
 * лист, второй экран, лента рендеров и рендер на весь экран, соседний проект, возврат, «Назад».
 * Прогулка — отдельно (walk.mjs). PART=1 — главная и открытие проекта, PART=2 — остальное (заход на главную
 * не меряется), PART=home — только главная; части не зависят друг от друга, без PART — всё подряд (≈1,5 мин).
 *   LAPTOP=1 — ноутбук владельца (1280×548, DPR 1,5, CPU 4×); COLD=1 — первый визит;
 *   FAST=1 — нетерпеливый посетитель (клик по проекту почти сразу после прихода на экран);
 *   TRACE=1 — причина каждого длинного кадра, LOAF=1, ONLY, JSON — см. steps.mjs; HEADLESS=1 — без окна.
 * Сайт должен быть собран и запущен (BASE — адрес). Пишет .perf/smooth.json.
 */
import { launch, sleep, W, H } from "./driver.mjs";
import { makeSteps } from "./steps.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const SLUG = process.env.SLUG ?? "nurafshon";
const FAST = !!process.env.FAST;
const d = await launch();
const { wheel, move, click, rect, clickSel, key, evaluate } = d;
const { step, load, visible, waitFor, finish } = await makeSteps(d, "smooth.json");
/** Нажать первый элемент, который виден в окне (ссылки есть и в шапке, и на втором экране). */
const clickVisible = async (sel) => {
  const r = await visible(sel);
  if (!r) throw new Error("не видно " + sel);
  await click(r.x, r.y);
};
const STRIP = 'ul[class*="RenderStrip"]';

const HOME = process.env.PART === "home"; // только главная, без открытия проекта (≈25 с)
const PART = HOME ? 1 : Number(process.env.PART ?? 0);
if (PART !== 2) {
  await load("интро (загрузка)", BASE + "/", 3300);
  await sleep(1200);
  await step("главная → резюме", () => wheel(W / 2, H / 2, 120), FAST ? 1300 : 3500);
  await step("резюме → проекты", () => wheel(W / 2, H / 2, 120), FAST ? 1300 : 6500, FAST ? 1300 : 5000);
  if (!FAST) {
    await step("проекты: макеты вращаются", async () => {}, 1500);
    await step("проекты → контакты", () => wheel(W / 2, H / 2, 120), 1600);
    await step("контакты → проекты", () => wheel(W / 2, H / 2, -120), 1500);
  }
} else {
  // Вторая часть: тот же путь до карточки, но без замера
  await d.navigate(BASE + "/");
  await sleep(4000);
  await wheel(W / 2, H / 2, 120);
  await sleep(2500);
  await wheel(W / 2, H / 2, 120);
  await sleep(6500);
}

if (HOME) await finish(), process.exit(0);

const card = await rect(`a[href="/projects/${SLUG}"]`);
await move(card.x, card.y);
await sleep(FAST ? 150 : 900);
if (PART === 2) {
  await click(card.x, card.y);
  await sleep(6000);
} else {
  await step("открытие проекта: переход", () => click(card.x, card.y), 2000);
  await step("проект: листы и сборка макета", async () => {}, 4500, 4500);
}
if (PART === 1) await finish(), process.exit(0);

await waitFor('div[class*="hit"][data-interactive]');
const hit = await rect('div[class*="hit"]');
await step("макет: на весь экран", () => click(hit.x, hit.y), 1300);
await step("макет: приближение", () => wheel(W / 2, H / 2, -100, 5, 80), 800);
await step("макет: вращение", async () => {
  await d.mouse("mousePressed", W / 2, H / 2, { button: "left", clickCount: 1 });
  for (let i = 1; i <= 20; i++) {
    await d.mouse("mouseMoved", W / 2 + i * 12, H / 2 + i * 3, { button: "left", buttons: 1 });
    await sleep(16);
  }
  await d.mouse("mouseReleased", W / 2 + 240, H / 2 + 60, { button: "left", clickCount: 1 });
}, 500);
await step("макет: закрытие (Esc)", () => key("Escape", "Escape", 27), 2000);

const track = await rect('ul[class*="SheetGallery"], ul[class*="track"]');
await step("листы: колесо над лентой", () => wheel(track.x, track.y, 100, 3, 400), 700);
await step("лист: открыть", async () => {
  const r = await visible('ul[class*="track"] li button');
  await click(r.x, r.y);
}, 1000);
await step("лист: приближение колесом", () => wheel(W / 2, H / 2, -100, 4, 80), 700);
await step("лист: закрыть", () => key("Escape", "Escape", 27), 1000);

await step("→ второй экран проекта", () => wheel(W / 2, 200, 120), 1600);
if (await rect(STRIP)) {
  const s = await rect(STRIP);
  await step("рендеры: колесо над лентой", () => wheel(s.x, s.y, 100, 4, 350), 800);
  await step("рендер: открыть", async () => {
    const r = await visible(STRIP + " li button");
    await click(r.x, r.y);
  }, 1200);
  await step("рендер: следующий", () => key("ArrowRight", "ArrowRight", 39), 900);
  await step("рендер: закрыть", () => key("Escape", "Escape", 27), 1000);
}
await step("соседний проект: переход", () => clickVisible('a[data-nav="proj-next"]'), 2000);
await step("соседний: сборка макета", async () => {}, 4000, 4000);
console.log("  →", await evaluate("location.pathname"));
await step("← Портфолио: разборка + переход", () => clickVisible('a[data-nav="proj-close"]'), 4000, 4000);

const card2 = await rect('a[href="/projects/nukus"]');
await move(card2.x, card2.y);
await sleep(600);
await step("открытие другого проекта", () => click(card2.x, card2.y), 2000);
await step("его сборка", async () => {}, 3500, 3500);
await step("«Назад» в браузере", () => evaluate("history.back(), 1"), 3500, 3500);
console.log("  →", await evaluate("location.pathname"));
await finish();
