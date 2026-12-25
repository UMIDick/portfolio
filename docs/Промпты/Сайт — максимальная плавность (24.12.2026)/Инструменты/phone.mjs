// Проверки телефона: node phone.mjs layers|listeners|net|tap  (BASE, GPU, HEADLESS, PORT, PROFILE)
process.env.MOBILE ??= "1";
const what = process.argv[2]; if (what === "net") process.env.NET ??= "4g";
const { launch, sleep, MW, MH } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const d = await launch(); const B = process.env.BASE, P = B + "/projects/nurafshon";
const go = (s) => d.evaluate(`document.documentElement.style.scrollBehavior="auto",document.querySelector(${JSON.stringify(s)}).scrollIntoView({block:"center"}),1`);
if (what === "layers") {
  const { execFile } = await import("node:child_process");
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${process.env.PORT ?? 9333}/json/version`)).json(); const w = new WebSocket(webSocketDebuggerUrl); await new Promise((r) => (w.onopen = r));
  const pid = await new Promise((r) => { w.onmessage = (m) => r(JSON.parse(m.data).result.processInfo.find((p) => p.type === "GPU")?.id); w.send(JSON.stringify({ id: 1, method: "SystemInfo.getProcessInfo" })); }); w.close();
  const show = (n) => new Promise((r) => execFile("powershell", ["-NoProfile", "-Command", `((Get-Counter '\\GPU Process Memory(pid_${pid}_*)\\Total Committed').CounterSamples | Measure-Object CookedValue -Sum).Sum/1MB`], { windowsHide: true }, (e, so) => { console.log(n.padEnd(26), "видеопамять", Math.round(+so.trim().replace(",", ".")), "МБ"); r(); }));
  await d.navigate(B + "/"); await sleep(3500); await show("обложка (интро)"); await sleep(11000); await show("обложка в покое");
  await go("#resume"); await sleep(6000); await show("резюме"); await go("#projects"); await sleep(5000); await show("проекты"); await go("#contacts"); await sleep(3000); await show("контакты");
  await d.navigate(P); await sleep(8000); await show("проект, 1-й экран"); await go("#overview"); await sleep(4000); await show("проект, 2-й экран");
}
if (what === "listeners") {
  const list = async (n) => {
    const { result } = await d.send("Runtime.evaluate", { expression: "[window,document,document.documentElement,document.body,...document.querySelectorAll('body *')]" });
    const { result: props } = await d.send("Runtime.getProperties", { objectId: result.objectId, ownProperties: true }); const c = {};
    for (const p of props) if (p.value?.objectId) { const { listeners } = await d.send("DOMDebugger.getEventListeners", { objectId: p.value.objectId }); for (const l of listeners) if (/^(touch|wheel|scroll|resize|pointermove)/.test(l.type)) { const k = `${l.type}${l.passive ? "" : " НЕ passive"} ${p.value.description?.slice(0, 60)}`; c[k] = (c[k] ?? 0) + 1; } }
    console.log("==", n); for (const [k, v] of Object.entries(c).sort()) console.log("  ", v, k);
  };
  await d.navigate(B + "/"); await sleep(6000); await list("главная"); await d.navigate(P); await sleep(6000); await list("проект");
}
if (what === "net") {
  const R = new Map(); const T0 = Date.now(); await d.send("Network.enable");
  d.on("Network.requestWillBeSent", (p) => R.set(p.requestId, { u: p.request.url.split("/").slice(-3).join("/").slice(-60), a: Date.now() - T0, pr: p.request.initialPriority }));
  d.on("Network.loadingFinished", (p) => { const r = R.get(p.requestId); if (r) (r.b = Date.now() - T0), (r.kb = Math.round(p.encodedDataLength / 1024)); });
  globalThis.dump = (from) => { for (const r of R.values()) if ((r.b ?? 1e9) > from && (r.kb ?? 99) > 30) console.log("      ", String(r.a - from).padStart(6), "→", String(r.b ? r.b - from : "…").padStart(6), String(r.kb ?? "?").padStart(5), "КБ", r.pr, r.u); };
  globalThis.now = () => Date.now() - T0;
  await d.navigate(P); await sleep(9000); await go('[data-sheets-panel] li:nth-child(1) button'); await sleep(1500);
  const wait = async (n, act) => { const f = now(); await act(); const t = Date.now(); let r; for (;;) { r = await d.evaluate(`(()=>{const i=document.querySelector("dialog[open] img");return i?JSON.stringify([i.currentSrc.split("/").pop(),i.complete&&i.naturalWidth>2000&&getComputedStyle(i).opacity!=="0"]):"null"})()`); if (JSON.parse(r)?.[1]) break; if (Date.now() - t > 40000) break; await sleep(60); } console.log(n.padEnd(34), Date.now() - t, "мс", r); if (process.env.DUMP) dump(f); };
  const left = () => d.swipe(300, 420, -200, 0);
  const tapOn = async (s) => { const r = await d.rect(s); await d.tap(r.x, r.y); };
  await wait("лист 1: открыть", () => tapOn('[data-sheets-panel] li:nth-child(1) button')); await wait("лист 2: сразу листнуть", left); await wait("лист 3: сразу листнуть", left);
  await d.key("Escape", "Escape", 27); await sleep(1500); await go("#overview"); await sleep(2500);
  await go('[aria-label="Рендеры"] li:nth-child(1) button'); await sleep(3500);
  await wait("рендер 1: открыть", () => tapOn('[aria-label="Рендеры"] li:nth-child(1) button')); await wait("рендер 2: сразу листнуть", left); await wait("рендер 3: сразу листнуть", left);
}
if (what === "tap") {
  const ev = async (n, act, ms = 1800) => { const t = await d.evaluate("performance.now()"); await act(); await sleep(ms); const e = JSON.parse(await d.evaluate(`JSON.stringify(window.__prof.events.filter(e=>e.start>${t}&&/pointer(down|up)|click|touch(start|end)/.test(e.name)).map(e=>[e.name,Math.round(e.dur),Math.round(e.delay)]))`)); console.log(n.padEnd(26), "до кадра с ответом", Math.max(0, ...e.map((x) => x[1])) || "<40", "мс", JSON.stringify(e.slice(0, 6))); const lo = JSON.parse(await d.evaluate(`JSON.stringify(window.__prof.loaf.filter(l=>l.start+l.dur>${t}&&l.start<${t}+600).map(l=>Math.round(l.start-${t})+"+"+Math.round(l.dur)+" стили "+Math.round(l.styleLayout)+" "+l.scripts.filter(s=>s.dur>8).map(s=>s.name.slice(0,50)+" "+s.src.slice(0,24)+" "+Math.round(s.dur)).join(", ")))`)); for (const l of lo) console.log("      ", l.slice(0, 260)); };
  const tapOn = async (s) => { const r = await d.rect(s); await d.tap(r.x, r.y); };
  if (process.env.AGAIN) { await d.navigate(B + "/"); await sleep(22000); }
  await d.navigate(B + "/"); await sleep(9000); await ev("кнопка «Резюме»", () => tapOn('a[href="#resume"]'), 2500);
  await go('a[href="/projects/nurafshon"]'); await sleep(4000); await ev("карточка проекта", () => tapOn('a[href="/projects/nurafshon"]'), 6500);
  await go('[data-sheets-panel] li:nth-child(1) button'); await sleep(900); await ev("лист", () => tapOn('[data-sheets-panel] li:nth-child(1) button')); await ev("лист: закрыть", () => tapOn('dialog[open] button[aria-label*="акрыть"]'));
  await go('[class*=coverStage]'); await sleep(900); await ev("макет на весь экран", () => tapOn('[class*=coverStage]'), 2500); await ev("макет: закрыть", () => d.tap(MW / 2, MH / 2), 2500);
  await ev("← Портфолио", () => tapOn('a[data-nav="proj-close"]'), 3500);
}
if (what === "warm") {
  await d.navigate(B + "/"); await sleep(13000); const e = await d.evaluate(`performance.now()`);
  if (process.env.AT) { await go("#projects"); await sleep(9000); }
  const l = JSON.parse(await d.evaluate(`JSON.stringify(window.__prof.loaf.filter(l=>l.start>2700&&l.dur>50).map(l=>Math.round(l.start)+" +"+Math.round(l.dur)+" блок "+Math.round(l.block)+" стили "+Math.round(l.styleLayout)+" | "+l.scripts.filter(s=>s.dur>4).map(s=>s.name.slice(0,40)+" "+s.src.slice(0,14)+":"+s.line+" "+Math.round(s.dur)+(s.forced>3?" (раскладка "+Math.round(s.forced)+")":"")).join(", ")))`)); for (const x of l) console.log(x.slice(0, 260));
}
await d.close(); process.exit(0);
