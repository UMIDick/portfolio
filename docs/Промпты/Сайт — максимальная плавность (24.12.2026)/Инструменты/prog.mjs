// Какие программы видеокарты собирает страница на чистом профиле и что их вызывает.
// MOBILE=1 COLD=1 SKIA=1 HEADLESS=1 BASE PORT PROFILE  CSS="<добавить стиль с самого начала>" URL=/projects/nurafshon SCROLL="#projects" node prog.mjs
process.env.COLD ??= "1"; process.env.SKIA = "1"; process.env.CPU ??= "1";
const { launch, sleep, out } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const { pipelineName } = await import("file:///C:/Claude/portfolio/site/scripts/perf/explain.mjs");
const { readFileSync, rmSync } = await import("node:fs");
const d = await launch();
if (process.env.NOWARM) await d.send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("gpu-warm", "[0]"); Object.defineProperty(navigator,"connection",{value:{saveData:true}})` });
if (process.env.CSS) await d.send("Page.addScriptToEvaluateOnNewDocument", { source: `const __s=()=>{const s=document.createElement("style");s.textContent=${JSON.stringify(process.env.CSS)};(document.head||document.documentElement).append(s)};document.documentElement?__s():new MutationObserver((m,o)=>{if(document.documentElement){o.disconnect();__s()}}).observe(document,{childList:true})` });
await d.traceStart();
await d.navigate(process.env.BASE + (process.env.URL_ ?? "/"));
await sleep(Number(process.env.MS ?? 4500));
if (process.env.SCROLL) for (const s of process.env.SCROLL.split(",")) { await d.evaluate(`performance.mark("прокрутка ${s}"),document.documentElement.style.scrollBehavior="auto",document.querySelector("${s}").scrollIntoView(),1`); await sleep(Number(process.env.MS2 ?? 3500)); }
if (process.env.SWIPE) for (let i = 0; i < +process.env.SWIPE; i++) { await d.evaluate(`performance.mark("прокрутка свайп ${i + 1}, y=" + Math.round(scrollY)),1`); await d.swipe(206, 640, 0, -430, { fling: i % 2 === 0 }); await sleep(Number(process.env.MS2 ?? 500)); }
if (process.env.OPEN) { await d.evaluate(`performance.mark("прокрутка → нажатие"),document.querySelector('a[href="/projects/${process.env.OPEN}"]').click(),1`); await sleep(5000); }
const f = `prog-${process.env.PROFILE}.json`; const log = console.log; console.log = () => {}; await d.traceStop(f); console.log = log; await d.close();
const { traceEvents: ev } = JSON.parse(readFileSync(out(f), "utf8")); if (!process.env.KEEP) rmSync(out(f), { force: true });
const nav = ev.find((e) => e.name === "navigationStart" && /localhost/.test(JSON.stringify(e.args)))?.ts ?? ev.filter((e) => e.ts > 0)[0].ts;
const marks = ev.filter((e) => /^прокрутка/.test(e.name)).map((e) => [e.ts, "── " + e.name]);
const seen = new Map(); for (const e of ev) if (e.name === "createGraphicsPipeline") { const n = pipelineName(e.args?.desc ?? "?"); if (!seen.has(n)) seen.set(n, [e.ts, 0]); seen.get(n)[1]++; }
const rows = [...[...seen].map(([n, [ts, c]]) => [ts, n.slice(0, 170) + (c > 1 ? ` ×${c}` : "")]), ...marks].sort((a, b) => a[0] - b[0]);
console.log(`# ${process.env.NAME ?? process.env.PROFILE}: программ ${seen.size}`); for (const [ts, n] of rows) if (!process.env.GREP || new RegExp(process.env.GREP).test(n) || n.startsWith("──")) console.log(String(Math.round((ts - nav) / 1000)).padStart(6), n);
