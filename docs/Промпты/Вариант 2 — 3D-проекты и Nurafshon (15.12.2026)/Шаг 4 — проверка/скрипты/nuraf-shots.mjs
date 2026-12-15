// Снимки страницы Nurafshon (оба экрана) и полноэкранного листа; живая проверка просмотра листов.
// node nuraf-shots.mjs <outDir>   (VW, VH, DPR, BASE)
import { writeFileSync, mkdirSync } from "node:fs";
import { launch, sleep } from "file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs";

const outDir = process.argv[2];
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? "http://localhost:3001";
const VW = Number(process.env.VW ?? 1920), VH = Number(process.env.VH ?? 1080), DPR = Number(process.env.DPR ?? 1);
const d = await launch({ port: 9336 });
const errors = [];
d.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
d.on("Runtime.consoleAPICalled", (p) => { if (p.type === "error") errors.push(p.args.map((a) => a.value ?? a.description).join(" ")); });
await d.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DPR, mobile: false });
const shot = async (name) => {
  const { data } = await d.send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
  writeFileSync(`${outDir}/${name}.jpg`, Buffer.from(data, "base64"));
  console.log("снимок", name);
};
await d.navigate(BASE + "/projects/nurafshon");
await sleep(Number(process.env.WAIT ?? 9000)); // укладка + печать + центрирование
await shot("page-1");
// листы: открыть 3-й, приблизить колесом, следующий лист стрелкой, закрыть Esc
const r = await d.evaluate(`(() => { const a = [...document.querySelectorAll('[data-sheets-panel] li button')].filter((b) => { const q = b.getBoundingClientRect(); return q.right < innerWidth - 40; })[0];
  if (!a) return null; const b = a.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, n: document.querySelectorAll('[data-sheets-panel] li button').length }; })()`);
console.log("лист 3:", JSON.stringify(r));
if (r) {
  await d.click(r.x, r.y);
  await sleep(1500);
  const open = await d.evaluate(`!!document.querySelector('dialog[open]')`);
  console.log("просмотр открыт:", open, "адрес:", await d.evaluate("location.hash"));
  await shot("sheet-open");
  await d.wheel(VW / 2, VH / 2, -240, 3, 80);
  await sleep(1200);
  await shot("sheet-zoom");
  await d.key("ArrowRight", "ArrowRight", 39);
  await sleep(1200);
  console.log("после →:", await d.evaluate("location.hash"));
  await d.key("Escape", "Escape", 27);
  await sleep(1500);
  console.log("закрыт:", !(await d.evaluate(`!!document.querySelector('dialog[open]')`)));
}
// второй экран
await d.wheel(VW / 2, VH * 0.25, 120);
await sleep(2500);
await shot("page-2");
console.log("ошибки:", errors.length ? errors.join("\n") : "нет");
await d.close?.();
process.exit(0);
