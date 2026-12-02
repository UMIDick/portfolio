// Снимки сайта: node site-shots.mjs <out-dir>  (сайт на http://localhost:3001)
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
const OUT = process.argv[2];
const BASE = "http://localhost:3001";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9400 + Math.floor(Math.random() * 400);
const prof = mkdtempSync(path.join(os.tmpdir(), "sshot-"));
const ch = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--window-size=1920,1080",
  "--hide-scrollbars", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tgt;
for (let i = 0; i < 100 && !tgt; i++) { await sleep(200); try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pend = new Map(); const logs = [];
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) logs.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
  if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 400));
  if (m.method === "Network.responseReceived" && m.params.response.status >= 400) logs.push(`HTTP ${m.params.response.status} ${m.params.response.url}`); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Runtime.enable"); await send("Network.enable"); await send("Page.enable");
const view = (w, h, mobile = false, dpr = 1) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile });
const shot = async (name, opts = {}) => { const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 88, ...opts });
  writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, "base64")); console.log("shot", name); };
const go = async (url) => { await send("Page.navigate", { url: BASE + url }); await sleep(1500); };
// Вращается ли макет: два снимка области холста с паузой — сколько байт PNG различается
const canvasShot = async () => { const r = await ev(`(() => { const c = document.querySelector('canvas'); if (!c) return null;
  const b = c.getBoundingClientRect(); const x = Math.max(0, b.left), y = Math.max(0, b.top);
  return { x, y, width: Math.min(innerWidth, b.right) - x, height: Math.min(innerHeight, b.bottom) - y }; })()`);
  if (!r || r.width < 2 || r.height < 2) return null;
  return (await send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } })).result.data; };
const canvasSig = null;
const diff = (a, b) => (a && b ? (a === b ? 0 : 1) : null);
const report = (label) => { console.log(label, logs.length ? "\n  " + logs.join("\n  ") : "— без ошибок"); logs.length = 0; };

// 1. Главная, компьютер
await view(1920, 1080);
await go("/");
await sleep(4500);
await shot("01 главная — интро.jpg");
await ev(`document.getElementById('projects').scrollIntoView({behavior:'instant'})`);
await sleep(8000);
await shot("02 главная — проекты (5 карточек).jpg");
const cards = await ev(`[...document.querySelectorAll('#projects a[href^="/projects/"]')].map(a => a.getAttribute('href') + ' ' + Math.round(a.getBoundingClientRect().width) + 'px @' + Math.round(a.getBoundingClientRect().left))`);
console.log("карточки:", JSON.stringify(cards));
report("главная");

// 2–3. Страницы проектов: макет собран и вращается, лента, экран 2
let n = 3;
for (const slug of ["datacentr", "nukus"]) {
  await view(1920, 1080);
  await go(`/projects/${slug}`);
  await sleep(14000);
  const a = await canvasShot();
  await shot(`0${n} ${slug} — экран 1 (3D).jpg`);
  await sleep(2500);
  const b = await canvasShot();
  console.log(slug, "холст:", a ? "есть" : "НЕТ", "кадр за 2,5 с изменился (вращается):", diff(a, b) === 1 ? "да" : "НЕТ");
  const info = await ev(`({ slides: document.querySelectorAll('[data-sheets-panel] img').length, title: document.querySelector('h1')?.textContent, kicker: document.querySelector('.kicker')?.textContent,
    meta: [...document.querySelectorAll('dl dd')].map(d => d.textContent).join(' | ') })`);
  console.log(slug, JSON.stringify(info));
  await ev(`document.getElementById('overview').scrollIntoView({behavior:'instant'})`);
  await sleep(3000);
  await shot(`0${n + 1} ${slug} — экран 2 (планшет).jpg`);
  report(slug);
  n += 2;
}

// 4. Телефон
await view(390, 844, true, 2);
await go("/");
await sleep(3000);
await ev(`document.getElementById('projects').scrollIntoView({behavior:'instant'})`);
await sleep(7000);
await shot("07 телефон — проекты.jpg");
await ev(`window.scrollBy(0, 700)`); await sleep(2500);
await shot("08 телефон — проекты, ниже.jpg");
report("телефон, главная");
for (const slug of ["datacentr", "nukus"]) {
  await go(`/projects/${slug}`);
  await sleep(14000);
  const a = await canvasShot(); await sleep(2500); const b = await canvasShot();
  console.log(slug, "телефон, холст:", a ? "есть" : "НЕТ", "вращается:", diff(a, b) === 1 ? "да" : "НЕТ");
  await shot(`${slug === "datacentr" ? "09" : "10"} телефон — ${slug}.jpg`);
  await ev(`window.scrollBy(0, 760)`); await sleep(2000);
  await shot(`${slug === "datacentr" ? "11" : "12"} телефон — ${slug}, текст и листы.jpg`);
  report("телефон, " + slug);
}
ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
