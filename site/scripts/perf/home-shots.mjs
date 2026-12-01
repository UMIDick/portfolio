/**
 * Снимки главной: резюме, проекты по группам, наведение, переход к кейсу и обратно.
 *   node scripts/perf/home-shots.mjs <папка>                 — десктоп 1600 × 1000
 *   MOBILE=1 DPR=2 node scripts/perf/home-shots.mjs <папка>  — телефон 390 × 844 (резюме и проекты)
 * Сайт должен быть собран и запущен (BASE, по умолчанию http://localhost:3001).
 * Печатает размеры: высота экранов и ширина карточек — чтобы проверить, что резюме помещается в окно.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { launch, sleep, MOBILE } from "./driver.mjs";

const [dir = ".perf/home-shots"] = process.argv.slice(2);
const BASE = process.env.BASE ?? "http://localhost:3001";
mkdirSync(dir, { recursive: true });

const d = await launch({ cpu: 1 });
const loaded = () => new Promise((r) => d.on("Page.loadEventFired", r));
const kind = MOBILE ? "mobile" : "desktop";
let n = 0;
const shot = async (name) => {
  const { data } = await d.send("Page.captureScreenshot", { format: "jpeg", quality: 88 });
  const file = path.join(dir, `${kind}-${String(++n).padStart(2, "0")} ${name}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  console.log("  ", path.basename(file));
};
const sizes = () =>
  d.evaluate(`(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();
      return { top: Math.round(b.top + scrollY), h: Math.round(b.height) }; };
    const cards = [...document.querySelectorAll("#projects a[href^='/projects/']")].map((a) => {
      const b = a.getBoundingClientRect(); return a.getAttribute("href").split("/").pop() + ":" + Math.round(b.width); });
    return { vh: innerHeight, resume: r("#resume"), projects: r("#projects"), cards };
  })()`);

const wait = loaded();
await d.send("Page.navigate", { url: `${BASE}/` });
await wait;
await sleep(4500);
console.log(JSON.stringify(await sizes()));

const toScreen = async (id) => {
  if (MOBILE) await d.evaluate(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({ behavior: "instant" })`);
  else await d.clickSel(`a[href="#${id}"]`).catch(async () => {
    await d.evaluate(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({ behavior: "instant" })`);
  });
};

// Резюме: каскад до конца карточек программ (~11 с)
await toScreen("resume");
await sleep(12000);
await shot("Резюме");
if (MOBILE) {
  await d.evaluate(`window.scrollBy({ top: innerHeight * 0.85, behavior: "instant" })`);
  await sleep(1500);
  await shot("Резюме — ниже");
} else {
  // Описание AutoCAD (раскрытие по нажатию)
  const r = await d.evaluate(`(() => { const b = [...document.querySelectorAll("#resume li")]
    .find((x) => x.textContent.includes("AutoCAD")); if (!b) return null; const q = b.getBoundingClientRect();
    return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; })()`);
  if (r) {
    await d.click(r.x, r.y);
    await sleep(1200);
    await shot("Резюме — описание AutoCAD");
    await d.click(r.x, r.y);
    await sleep(800);
  }
}

// Проекты: каскад групп (~7 с)
if (MOBILE) await toScreen("projects");
else await d.wheel(800, 500, 120);
await sleep(9000);
await shot("Проекты");
if (MOBILE) {
  await d.evaluate(`window.scrollBy({ top: innerHeight * 0.85, behavior: "instant" })`);
  await sleep(1500);
  await shot("Проекты — ниже");
} else {
  const c = await d.rect(`#projects a[href="/projects/datacentr"]`);
  await d.move(c.x, c.y);
  await sleep(900);
  await shot("Проекты — наведение на Datacentr");
  // Переход карточка → кейс и обратно «← Портфолио»
  await d.click(c.x, c.y);
  await sleep(3500);
  await shot("Кейс Datacentr после перехода");
  await d.clickSel(`a[data-nav="proj-close"]`).catch(() => d.send("Page.navigate", { url: `${BASE}/#projects` }));
  await sleep(3500);
  await shot("Возврат на главную");
  console.log(JSON.stringify(await d.evaluate(`({ url: location.href, y: scrollY })`)));
}
await d.close?.();
process.exit(0);
