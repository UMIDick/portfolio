// Сколько стоит стиль: одна страница, CSS включается и выключается попеременно (PAIRS раз по 2 с), медиана загрузки видеокарты
//   MOBILE=1 GPU=low HEADLESS=1 BASE=… AT="#contacts" CSS="…" node toggle.mjs
import { execFile } from "node:child_process";
process.env.MOBILE ??= "1";
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const PORT = Number(process.env.PORT ?? 9333), N = Number(process.env.PAIRS ?? 4);
const d = await launch();
const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
const w = new WebSocket(webSocketDebuggerUrl); await new Promise((r) => (w.onopen = r));
const pid = await new Promise((r) => { w.onmessage = (m) => r(JSON.parse(m.data).result.processInfo.find((p) => p.type === "GPU")?.id); w.send(JSON.stringify({ id: 1, method: "SystemInfo.getProcessInfo" })); });
w.close();
const load = (n) => new Promise((r) => execFile("powershell", ["-NoProfile", "-Command", `$s=(Get-Counter '\\GPU Engine(pid_${pid}_*engtype_3D)\\Utilization Percentage' -SampleInterval 1 -MaxSamples ${n} -ErrorAction SilentlyContinue); ($s | % { ($_.CounterSamples | Measure-Object CookedValue -Sum).Sum } | Measure-Object -Average).Average`], { windowsHide: true }, (e, so) => r(+(+so.trim().replace(",", ".")).toFixed(1))));
await d.navigate(process.env.BASE + (process.env.URL_ ?? "/"));
await sleep(9000);
if (process.env.AT) await d.evaluate(`document.documentElement.style.scrollBehavior="auto",document.querySelector("${process.env.AT}").scrollIntoView(),1`);
await sleep(Number(process.env.WAIT_ ?? 9000));
const A = [], B = [];
for (let i = 0; i < N; i++) {
  A.push(await load(2));
  await d.evaluate(`(()=>{const s=document.createElement("style");s.id="tg";s.textContent=${JSON.stringify(process.env.CSS)};document.head.append(s);return 1})()`);
  await sleep(500); B.push(await load(2));
  await d.evaluate(`document.getElementById("tg").remove(),1`); await sleep(500);
}
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
console.log(process.env.NAME ?? process.env.AT ?? "обложка", "как есть", med(A), `[${A}]`, " с CSS", med(B), `[${B}]`);
await d.close();
