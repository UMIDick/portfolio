/**
 * Что и сколько качается: главная → раздел проектов → страница Nurafshon → второй экран → (WALK=1) прогулка.
 * По каждому экрану — всего, самые тяжёлые файлы, картинки крупнее показа (в 1,6 раза и больше) и файлы,
 * скачанные впустую (картинка в кэше есть, а на странице её в таком размере нет — видно по списку).
 * LAPTOP=1 | MOBILE=1, NET=4g — время как на телефоне. Чистый профиль обязателен (COLD ставится сам).
 */
import { writeFileSync } from "node:fs";
process.env.COLD ??= "1";
const { launch, sleep, out, MOBILE } = await import("./driver.mjs");
const BASE = process.env.BASE ?? "http://localhost:3000";
const d = await launch();
await d.send("Network.enable");
const req = new Map();
let t0 = 0;
d.on("Network.requestWillBeSent", (p) => req.set(p.requestId, { url: p.request.url.replace(BASE, ""), start: p.timestamp }));
d.on("Network.loadingFinished", (p) => { const r = req.get(p.requestId); if (r) (r.kb = Math.round(p.encodedDataLength / 1024)), (r.end = p.timestamp); });
const report = {};
const done = async (name) => {
  const list = [...req.values()].filter((r) => r.kb !== undefined && !r.used).map((r) => ((r.used = true), { url: r.url.slice(0, 110), kb: r.kb, from: +(r.start - t0).toFixed(1), to: +(r.end - t0).toFixed(1) })).sort((a, b) => b.kb - a.kb);
  const big = JSON.parse(await d.evaluate(`JSON.stringify([...document.images].filter((m) => m.complete && m.naturalWidth && m.clientWidth).map((m) => ({ src: decodeURI(m.currentSrc).replace(location.origin, ""), file: m.naturalWidth, need: Math.round(m.clientWidth * devicePixelRatio) })).filter((m) => m.file > m.need * 1.6 && m.file > 400 && !m.src.endsWith(".svg")).slice(0, 12))`));
  report[name] = { files: list.length, mb: +(list.reduce((s, r) => s + r.kb, 0) / 1024).toFixed(2), top: list.slice(0, 14), oversize: big };
  console.log(`\n## ${name}: файлов ${list.length}, ${report[name].mb} МБ`);
  for (const r of list.slice(0, 14)) console.log(`   ${String(r.kb).padStart(5)} КБ  ${r.from}–${r.to} с  ${r.url}`);
  for (const b of big) console.log(`   больше показа: ${b.src} — ${b.file} px при нужных ${b.need}`);
};
const to = (sel) => d.evaluate(`document.documentElement.style.scrollBehavior = "auto", document.querySelector(${JSON.stringify(sel)}).scrollIntoView(), 1`);
const slow = process.env.NET ? 2 : 1;
d.on("Page.frameStartedLoading", () => {});
await d.navigate(BASE + "/");
await sleep(300);
t0 = Math.min(...[...req.values()].map((r) => r.start));
await sleep(6000 * slow);
await done("главная: первые 6 секунд, обложка");
await to("#resume"); await sleep(2500);
await to("#projects"); await sleep(8000 * slow);
await done("главная: резюме и проекты");
const c = await d.rect('a[href="/projects/nurafshon"]');
await (MOBILE ? d.tap(c.x, c.y) : d.click(c.x, c.y));
await sleep(8000 * slow);
await done("проект Nurafshon: первый экран");
await to("#overview"); await sleep(3500 * slow);
await done("проект Nurafshon: второй экран");
if (process.env.WALK) {
  await d.clickSel('button[class*="WalkCover"]');
  await sleep(25000);
  await done("прогулка: 25 секунд");
}
writeFileSync(process.env.JSON ?? out("weight.json"), JSON.stringify(report, null, 1));
await d.close();
