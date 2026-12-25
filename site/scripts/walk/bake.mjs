/**
 * Что движок прогулки считает и рисует при каждом входе, а можно один раз: средняя яркость карт света,
 * миниатюры комнат — и какие свои файлы он берёт до первой комнаты. Запускает copy-walk.mjs на своей копии
 * без настройки (CFG.bake): [MOBILE=1] node scripts/walk/bake.mjs <адрес прогулки> <куда JSON>
 */
import { writeFileSync } from "node:fs";
process.env.HEADLESS = "1";
if (!process.env.MOBILE) process.env.LAPTOP = "1";
const { launch, sleep } = await import("../perf/driver.mjs");
const d = await launch({ cpu: 1 });
await d.navigate(process.argv[2]);
const read = () => d.evaluate(`(() => { const w = window.__pf?.w; if (!w || !w.revealed) return null;
  if (!w.mx.info().rooms.every((r) => r.lo || r.full) || w.thumbs.size < 6) return null;
  const assets = performance.getEntriesByType("resource").map((e) => new URL(e.name).pathname).filter((p) => p.startsWith("/assets/")).map((p) => p.slice(8));
  return JSON.stringify({ means: window.__pf.means, thumbs: Object.fromEntries(w.thumbs), assets: [...new Set(assets)] }); })()`);
let r = null;
for (let i = 0; i < 200 && !r; i++) await sleep(350), (r = await read());
if (!r) {
  await d.close();
  throw new Error("прогулка не догрузилась");
}
const assets = JSON.parse(r).assets;
// Последние миниатюры движок рисует, когда пришли все полные комнаты
await sleep(6000);
writeFileSync(process.argv[3], JSON.stringify({ ...JSON.parse(await read()), assets }));
await d.close();
