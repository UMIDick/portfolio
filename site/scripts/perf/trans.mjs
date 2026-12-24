/**
 * Только переходы между страницами — коротко (≈45 с на заход): открытие проекта, соседний, «← Портфолио»,
 * открытие другого, «Назад». Главная не меряется. Для правок шага 3 плавности.
 *   LAPTOP=1 GPU=low node scripts/perf/trans.mjs           — BASE, COLD, TRACE=1, ONLY, JSON — как у smooth.mjs
 *   LOOPS=2 — весь круг столько раз. FAST=1 — нетерпеливый посетитель: клики без ожидания макетов.
 */
import { launch, sleep, W, H, MOBILE } from "./driver.mjs";
import { makeSteps } from "./steps.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const FAST = !!process.env.FAST;
// READ=12000 — посетитель читает резюме столько мс: на первом заходе успевает прогрев видеокарты
const READ = Number(process.env.READ ?? 0);
const LOOPS = Number(process.env.LOOPS ?? 1);
const d = await launch();
const { step, visible, waitFor, finish } = await makeSteps(d, "trans.json");
const press = async (sel) => {
  const r = await visible(sel);
  if (!r) throw new Error("не видно " + sel);
  if (MOBILE) return d.tap(r.x, r.y);
  await d.click(r.x, r.y);
};
const hover = async (sel) => {
  if (MOBILE) return d.evaluate(`document.querySelector('${sel}').scrollIntoView({ block: "center", behavior: "instant" }), 1`), sleep(500);
  const r = await d.rect(sel);
  await d.move(r.x, r.y);
  await sleep(FAST ? 100 : 700);
};
const path = () => d.evaluate("location.pathname");
const expect = async (p) => {
  const now = await path();
  if (now !== p) throw new Error(`ждали ${p}, а открыто ${now}`);
};
const live = () => (FAST ? sleep(300) : waitFor('div[class*="hit"][data-interactive]'));

await d.navigate(BASE + "/");
await sleep(FAST ? 1500 : 4500);
if (MOBILE) await d.evaluate(`document.documentElement.style.scrollBehavior = "auto", document.querySelector("#projects").scrollIntoView(), 1`);
else for (let i = 0; i < 2; i++) await d.wheel(W / 2, H / 2, 120), await sleep(i === 0 && READ ? READ : FAST ? 1300 : 1800);
await sleep(FAST ? 0 : 5500);
// Повторный заход — тот, где прогрев видеокарты уже был: в первый раз на этой сборке дождаться его конца
if (!process.env.COLD && !FAST) for (let t = 0; t < 20000 && !(await d.evaluate(`localStorage.getItem("gpu-warm")`)); t += 500) await sleep(500);

for (let k = 0; k < LOOPS; k++) {
  await hover('a[href="/projects/nurafshon"]');
  await step("открытие проекта", () => press('a[href="/projects/nurafshon"]'), FAST ? 1600 : 3600, FAST ? 1600 : 3600);
  await expect("/projects/nurafshon");
  await live();
  // У телефона ссылок на соседей в шапке нет — они на втором экране
  if (MOBILE) await d.evaluate(`document.querySelector('#overview a[data-nav="proj-next"]').scrollIntoView({ block: "center", behavior: "instant" }), 1`), await sleep(600);
  await step("соседний проект", () => press('a[data-nav="proj-next"]'), FAST ? 1600 : 3600, FAST ? 1600 : 3600);
  await expect("/projects/datacentr");
  await live();
  await step("← Портфолио", () => press('a[data-nav="proj-close"]'), FAST ? 3000 : 4000, FAST ? 3000 : 4000);
  await expect("/");
  if (!FAST) await sleep(1500);
  await hover('a[href="/projects/nukus"]');
  await step("открытие другого", () => press('a[href="/projects/nukus"]'), FAST ? 1600 : 3600, FAST ? 1600 : 3600);
  await expect("/projects/nukus");
  await live();
  await step("«Назад»", () => d.evaluate("history.back(), 1"), FAST ? 3000 : 4000, FAST ? 3000 : 4000);
  await expect("/");
  if (!FAST) await sleep(1500);
}
await finish();
