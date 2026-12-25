/**
 * Прогулка отдельной страницей: загрузка до первой комнаты и дальше, пока не придут остальные; TRACE=<имя файла в .perf> —
 * трассировка с функциями (JSPROF=1). Печатает: первая комната, все комнаты, паузы главного потока дольше 50 мс, журнал движка.
 * BASE=… LAPTOP=1 HEADLESS=1 GPU=low COLD=1 node scripts/perf/walk-load.mjs [параметры адреса]
 */
import { launch, sleep, MOBILE } from "./driver.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3024";
const WALK = process.env.WALK ?? "/c/nurafshon-walk00/";
const d = await launch();
let bytes = 0;
await d.send("Network.enable");
d.on("Network.loadingFinished", (p) => (bytes += p.encodedDataLength));
if (process.env.TRACE) await d.traceStart();
const t0 = Date.now();
await d.navigate(`${BASE}${WALK}?w3hour=12${process.argv[2] ? "&" + process.argv[2] : ""}`);
let first = 0, all = 0, mb1 = 0;
while (Date.now() - t0 < Number(process.env.MAX ?? 45000)) {
  const s = await d.evaluate(`(() => { const h = window.__su?.interior?.w3health?.(); if (!h) return 0; const gone = !document.querySelector(".xo-load:not(.off):not([hidden])") || [...document.querySelectorAll(".xo-load")].every((e) => +getComputedStyle(e).opacity < 0.05 || getComputedStyle(e).display === "none"); return (gone ? 1 : 0) + (gone && h.rooms?.length && h.rooms.every((r) => r.shown === "full") ? 1 : 0); })()`).catch(() => 0);
  if (s >= 1 && !first) (first = Date.now() - t0), (mb1 = bytes);
  if (s >= 2) { all = Date.now() - t0; break; }
  if (MOBILE && first && Date.now() - t0 > first + 8000) break;
  await sleep(60);
}
await sleep(1500);
if (process.env.TRACE) await d.traceStop(process.env.TRACE);
const gaps = JSON.parse(await d.evaluate("JSON.stringify(window.__prof.gaps)")).filter((g) => g.gap > 50);
const sum = (a) => a.reduce((s, g) => s + g.gap, 0);
const before = gaps.filter((g) => g.t < first), after = gaps.filter((g) => g.t >= first);
console.log(`первая комната ${first} мс (${(mb1 / 1e6).toFixed(1)} МБ), все ${all || "—"} мс (${(bytes / 1e6).toFixed(1)} МБ)`);
console.log(`паузы до первой комнаты: ${before.length}, сумма ${sum(before)}, худшие ${before.map((g) => g.gap).sort((a, b) => b - a).slice(0, 8).join(" ")}`);
console.log(`паузы после: ${after.length}, сумма ${sum(after)}, худшие ${after.map((g) => g.gap).sort((a, b) => b - a).slice(0, 8).join(" ")}`);
if (process.env.LOG) console.log(await d.evaluate(`__su.interior.w3().log?.join("\\n") ?? Object.keys(__su.interior.w3()).join(" ")`));
await d.close();
