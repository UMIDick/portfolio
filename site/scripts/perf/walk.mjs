/**
 * Прогулка по квартире (iframe с копией XONADON): вход со страницы Nurafshon, когда появляется первая
 * комната, первые 10 секунд внутри (поворот взгляда и шаг вперёд), выход и страница после выхода.
 * Кадры — счётчиком на странице сайта; прогулка в своём процессе (Document-Isolation-Policy) — ещё и внутри неё.
 * LOOK=<мс> — сколько посетитель смотрит на кнопку «Войти» (5000; нетерпеливый — 200, сразу после открытия страницы).
 * Около 40 секунд. LAPTOP=1 или MOBILE=1, COLD, NET, TRACE, HEADLESS — как у остальных (driver.mjs, steps.mjs).
 * Пишет .perf/walk.json (у шага загрузки — firstRoom, мс, и сколько скачано).
 */
import { launch, sleep, MOBILE, W, H, MW, MH } from "./driver.mjs";
import { makeSteps } from "./steps.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const d = await launch();
const { evaluate, rect } = d;
const [vw, vh] = MOBILE ? [MW, MH] : [W, H];
let bytes = 0;
await d.send("Network.enable");
d.on("Network.loadingFinished", (p) => (bytes += p.encodedDataLength));
const { step, finish } = await makeSteps(d, "walk.json");
const press = (x, y) => (MOBILE ? d.tap(x, y) : d.click(x, y));
const drag = async (dx, dy) => {
  if (MOBILE) return d.swipe(vw * 0.6, vh * 0.4, dx, dy, { steps: 30 });
  await d.mouse("mousePressed", vw / 2, vh / 2, { button: "left", clickCount: 1 });
  for (let i = 1; i <= 30; i++) await d.mouse("mouseMoved", vw / 2 + (dx * i) / 30, vh / 2 + (dy * i) / 30, { button: "left", buttons: 1 }), await sleep(16);
  await d.mouse("mouseReleased", vw / 2 + dx, vh / 2 + dy, { button: "left", clickCount: 1 });
};
const heap = async () => Math.round((await d.send("Performance.getMetrics")).metrics.find((m) => m.name === "JSHeapUsedSize").value / 2 ** 20);
await d.send("Performance.enable");

await d.navigate(BASE + "/projects/nurafshon");
const LOOK = Number(process.env.LOOK ?? 5000);
await sleep(LOOK < 1000 ? 1500 : 4500);
await evaluate(`document.documentElement.style.scrollBehavior = "auto", document.querySelector('button[class*="WalkCover"]').scrollIntoView({ block: "center" }), 1`);
await sleep(400);
if (LOOK > 700) await step("кнопка «Войти» на экране", async () => {}, LOOK, LOOK);
else await sleep(LOOK);
const heap0 = await heap();
const b = await rect('button[class*="WalkCover"]');
const mb0 = +(bytes / 1e6).toFixed(1);
bytes = 0;
// Экран загрузки снят — первая комната видна
const ready = `(() => { const l = [...document.querySelectorAll(".xo-load")].filter((e) => { const s = getComputedStyle(e); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0.05; });
  return document.querySelector("canvas") && !l.length ? 1 : 0; })()`;
await step("прогулка: вход → первая комната", async () => {
  const t0 = Date.now();
  await press(b.x, b.y);
  while (!(await d.inside(ready))) {
    if (Date.now() - t0 > 60000) throw new Error("прогулка не открылась за 60 с");
    await sleep(50);
  }
  return { firstRoom: Date.now() - t0, mb: +(bytes / 1e6).toFixed(1) };
}, 300);
if (process.env.SHOT) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(process.env.SHOT, Buffer.from((await d.send("Page.captureScreenshot", { format: "jpeg", quality: 85 })).data, "base64"));
}
await step("прогулка: первые 10 секунд", async () => {
  await sleep(700);
  for (const [dx, dy] of [[-vw * 0.3, 0], [vw * 0.25, 20], [-vw * 0.3, -20]]) await drag(dx, dy), await sleep(700);
  if (!MOBILE) {
    await d.send("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
    await sleep(1500);
    await d.send("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
  }
  await drag(vw * 0.3, 0);
  return { mb: +(bytes / 1e6).toFixed(1) };
}, MOBILE ? 3500 : 2500);
await sleep(500);
const isolated = d.isolated();
if (process.env.LOG) console.log(await d.inside(`window.__su.interior.w3().log?.join("\\n")`));
const x = await rect('dialog[open] button[class*="close"]');
await step("прогулка: выход", () => press(x.x, x.y), 1500);
await step("страница после выхода", async () => {}, 2000, 2000);
console.log(`первая комната — см. firstRoom; память JS: до ${heap0} МБ, после выхода ${await heap()} МБ; скачано до входа ${mb0} МБ, после ${(bytes / 1e6).toFixed(1)} МБ; отдельный процесс: ${isolated ? "да" : "нет"}`);
await finish();
