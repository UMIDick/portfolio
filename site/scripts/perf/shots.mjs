/**
 * Эталонные снимки всех экранов — доказать, что правка не изменила вид.
 * Снять:    LAPTOP=1 node scripts/perf/shots.mjs <папка>     (или MOBILE=1; BASE — адрес; HEADLESS=1)
 * Сравнить: node scripts/perf/shots.mjs compare <эталон> <новые> [порог, % точек = 0.05]
 *   печатает по каждому снимку долю заметно изменившихся точек; отличия — в <новые>/diff-*.png.
 * Снимается при prefers-reduced-motion (3D не вращается, каскады на местах, свечение стоит) — поэтому
 * два запуска подряд дают одинаковые картинки. LIVE=1 — обычный режим, для просмотра глазами.
 * PART=home|projects — только главная или только страницы проектов (можно запускать одновременно).
 * WAIT3D=14000 — сколько ждать 3D-карточки на экране проектов (по умолчанию 5000: когда макеты успевают
 * ожить раньше, снимок «главная-03» отличается от эталона — там карточки ещё плоские).
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

if (process.argv[2] === "compare") {
  const { default: sharp } = await import("sharp");
  const [a, b, lim = "0.05"] = process.argv.slice(3);
  let bad = 0;
  const names = readdirSync(a).filter((f) => f.endsWith(".png") && !f.startsWith("diff-"));
  await Promise.all(
    names.map(async (f) => {
      if (!existsSync(path.join(b, f))) return bad++, console.log(`НЕТ      ${f}`);
      const [A, B] = await Promise.all([a, b].map((dir) => sharp(path.join(dir, f)).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
      if (A.info.width !== B.info.width || A.info.height !== B.info.height) return bad++, console.log(`РАЗМЕР   ${f}`);
      const n = A.info.width * A.info.height;
      const diff = Buffer.alloc(n);
      let cnt = 0;
      let max = 0;
      for (let i = 0; i < n; i++) {
        const v = Math.max(Math.abs(A.data[i * 3] - B.data[i * 3]), Math.abs(A.data[i * 3 + 1] - B.data[i * 3 + 1]), Math.abs(A.data[i * 3 + 2] - B.data[i * 3 + 2]));
        if (v > max) max = v;
        if (v > 8) cnt++, (diff[i] = 255);
      }
      const pct = (100 * cnt) / n;
      if (pct > +lim) {
        bad++;
        await sharp(diff, { raw: { width: A.info.width, height: A.info.height, channels: 1 } }).png().toFile(path.join(b, "diff-" + f));
      }
      console.log(`${pct > +lim ? "ОТЛИЧИЕ" : "ок     "}  ${f.padEnd(34)} изменилось ${pct.toFixed(3)} % точек, наибольшая разница ${max}`);
    }),
  );
  console.log(bad ? `Отличий: ${bad} из ${names.length}` : `Все ${names.length} снимков совпали`);
  process.exit(bad ? 1 : 0);
}

const { launch, sleep, MOBILE, W, H, MW, MH } = await import("./driver.mjs");
const DIR = process.argv[2];
if (!DIR) throw new Error("куда снимать? node shots.mjs <папка>");
mkdirSync(DIR, { recursive: true });
const BASE = process.env.BASE ?? "http://localhost:3000";
const PART = process.env.PART ?? "home,projects";
const LIVE = !!process.env.LIVE;
const d = await launch();
const { evaluate, rect, key } = d;
const vh = MOBILE ? MH : H;
if (!LIVE) await d.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
// Пока готовится макет соседнего проекта, общий холст показывает его, а не свой (ошибка сайта, найдена 25.12.2026,
// шаг 3 плавности). Поэтому ждём, пока загрузятся все три макета и видеокарта 3 с ничего не рисует
await d.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => { window.__gl = 0; const P = window.WebGL2RenderingContext?.prototype; if (!P) return; for (const k of ["drawElements", "drawArrays"]) { const f = P[k]; P[k] = function (...a) { window.__gl = performance.now(); return f.apply(this, a); }; } })()`,
});
const still = async (max = 30000) => {
  for (let t = 0; t < max && !LIVE; t += 300) {
    if (await evaluate(`performance.getEntriesByType("resource").filter((r) => r.name.includes("model.glb")).length >= 3 && performance.now() - window.__gl > 3000`)) return;
    await sleep(300);
  }
};
const press = (x, y) => (MOBILE ? d.tap(x, y) : d.click(x, y));
const away = () => (MOBILE ? null : d.move(2, 2)); // курсор не должен «наводиться» на карточки
const shot = async (name) => {
  const { data } = await d.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.join(DIR, name + ".png"), Buffer.from(data, "base64"));
  console.log(name);
};
const go = async (url, ms) => {
  await d.navigate(BASE + url);
  await sleep(ms);
  await evaluate(`document.documentElement.style.scrollBehavior = "auto", 1`);
  await away();
};
const scrollTo = async (y) => (await evaluate(`window.scrollTo(0, ${y}), 1`), await sleep(900));
/** Дождаться, пока все картинки в окне загружены. */
const images = async () => {
  for (let i = 0; i < 40; i++) {
    if (await evaluate(`[...document.images].filter((m) => { const r = m.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }).every((m) => m.complete)`)) break;
    await sleep(150);
  }
  await sleep(250);
};
/** Страница целиком: по экранам [data-screen], на телефоне — шагами в одно окно. */
const pages = async (prefix) => {
  const ys = MOBILE
    ? await (async () => {
        // Первый проход: раскрыть содержимое (content-visibility) — высота станет настоящей
        for (let y = 0; y < (await evaluate("document.documentElement.scrollHeight")); y += vh * 0.8) await evaluate(`window.scrollTo(0, ${y}), 1`), await sleep(350);
        const h = await evaluate("document.documentElement.scrollHeight");
        const list = [];
        for (let y = 0; y < h - vh; y += vh - 60) list.push(Math.round(y));
        return [...list, h - vh];
      })()
    : JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll("[data-screen]")].map((e) => Math.round(e.getBoundingClientRect().top + scrollY)))`));
  for (let i = 0; i < ys.length; i++) {
    await scrollTo(ys[i]);
    await sleep(prefix === "главная" && !MOBILE && i === 2 ? Number(process.env.WAIT3D ?? 5000) : 900); // 3D-макеты собираются
    await images();
    await shot(`${prefix}-${String(i + 1).padStart(2, "0")}`);
  }
};

if (PART.includes("home")) {
  await go("/", 4500);
  // На низком окне «Резюме» ужимается в первую паузу после интро (FitScreens); до этого экраны ниже него стоят не на местах
  if (!MOBILE) for (let i = 0; i < 60 && (await evaluate(`[...document.querySelectorAll("[data-fit]")].some((e) => e.getBoundingClientRect().height > innerHeight + 4)`)); i++) await sleep(150);
  await pages("главная");
}
if (PART.includes("projects")) {
  for (const slug of ["nurafshon", "datacentr", "nukus"]) {
    await go("/projects/" + slug, 6500);
    // Соседние макеты готовятся, когда свой ушёл из окна: уйти вниз, дождаться их и вернуться — свой кадр рисуется заново
    await scrollTo(99999);
    await still();
    await scrollTo(0);
    await sleep(900);
    await pages(slug);
    if (slug !== "nurafshon") continue;
    // Полноэкранные просмотры: макет, лист, рендер
    await scrollTo(0);
    await sleep(500);
    const hit = await rect('div[class*="hit"]');
    await press(hit.x, hit.y);
    await sleep(1800);
    await shot("просмотр-макет");
    await key("Escape", "Escape", 27);
    await sleep(1500);
    for (const [name, sel] of [["просмотр-лист", 'ul[class*="track"] li:nth-child(1) button'], ["просмотр-рендер", 'ul[class*="RenderStrip"] li:nth-child(1) button']]) {
      await evaluate(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: "center" }), 1`);
      await sleep(900);
      const r = await rect(sel);
      await press(r.x, r.y);
      await sleep(2200);
      await images();
      await shot(name);
      await key("Escape", "Escape", 27);
      await sleep(900);
    }
  }
}
await d.close();
