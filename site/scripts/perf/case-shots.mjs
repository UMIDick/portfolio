/**
 * Снимки страниц-кейсов по экранам (для отчёта владельцу и проверки вёрстки).
 *   node scripts/perf/case-shots.mjs <папка> [slug …]          — десктоп 1600 × 1000
 *   MOBILE=1 DPR=2 node scripts/perf/case-shots.mjs <папка> …  — телефон 390 × 844
 * Сайт должен быть собран и запущен (BASE, по умолчанию http://localhost:3001).
 * Имена: <slug>-<desktop|mobile>-NN.jpg — экраны сверху вниз, последний прижат к низу.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { launch, sleep, MOBILE } from "./driver.mjs";

const [dir = ".perf/case-shots", ...slugs] = process.argv.slice(2);
const BASE = process.env.BASE ?? "http://localhost:3001";
const list = slugs.length ? slugs : ["datacentr", "nukus"];
mkdirSync(dir, { recursive: true });

const d = await launch({ cpu: 1 });
const loaded = () => new Promise((r) => d.on("Page.loadEventFired", r));

// Картинки в окне догрузились (next/image — lazy) и декодированы
const settle = () =>
  d.evaluate(`(async () => {
    await document.fonts.ready;
    const vis = [...document.images].filter((i) => { const r = i.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.width > 0; });
    const t = Date.now();
    while (vis.some((i) => !i.complete) && Date.now() - t < 8000) await new Promise((r) => setTimeout(r, 100));
    await Promise.all(vis.map((i) => i.decode().catch(() => {})));
    return vis.length;
  })()`);

const kind = MOBILE ? "mobile" : "desktop";
for (const slug of list) {
  const wait = loaded();
  await d.send("Page.navigate", { url: `${BASE}/projects/${slug}` });
  await wait;
  await sleep(1500);
  const { total, vh } = await d.evaluate(`({ total: document.documentElement.scrollHeight, vh: innerHeight })`);
  const tops = [];
  for (let y = 0; y < total - vh; y += vh) tops.push(y);
  tops.push(total - vh);
  let n = 0;
  for (const y of [...new Set(tops)]) {
    await d.evaluate(`window.scrollTo({ top: ${y}, behavior: "instant" })`);
    await sleep(400);
    await settle();
    await sleep(1800); // числа «набегают» (1,4 с), кадры всплывают
    const { data } = await d.send("Page.captureScreenshot", { format: "jpeg", quality: 85 });
    const file = path.join(dir, `${slug}-${kind}-${String(++n).padStart(2, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
  }
  console.log(`${slug} ${kind}: ${n} экранов, страница ${total}px`);
}
await d.close?.();
process.exit(0);
