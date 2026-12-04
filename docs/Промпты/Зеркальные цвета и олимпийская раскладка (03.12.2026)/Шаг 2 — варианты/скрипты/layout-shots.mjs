// Снимки «олимпийской» раскладки карточек на собранном сайте (http://localhost:3001, ветка olympic-layout).
// Вариант А ★ — как собрано; Б — порядок 1а (школа, Datacentr, Nukus | башня, квартира): браузер
// переставляет карточки до каскада; В — А + лёгкое перекрытие рядов (CSS подмешивается в страницу).
// node layout-shots.mjs <папка снимков>   ONLY=имя,имя — только эти снимки; FILM=0 — без кадров анимации
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [OUT] = process.argv.slice(2);
const BASE = "http://localhost:3001";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ORDER_B = ["school", "datacentr", "nukus", "tower", "flat"];
// Перекрытие: нижний ряд поднят на 8 % карточки и лежит поверх верхнего (с лёгкой тенью)
const CSS_V = `#projects [class*="grid"] > a:nth-child(n+4) { margin-top: calc(-0.08 * var(--card) - var(--row-gap)); }
#projects [class*="grid"] > a:nth-child(n+4) [class*="icon"] { box-shadow: 0 -6px 22px rgba(0,0,0,.55); }`;

const SHOTS = [
  { name: "1920 А", v: "А", w: 1920, h: 1080, hover: ["tower", "datacentr"], focus: "school", film: true },
  { name: "1920 Б", v: "Б", w: 1920, h: 1080 },
  { name: "1920 В", v: "В", w: 1920, h: 1080, hover: ["tower"] },
  { name: "1366 А", v: "А", w: 1366, h: 768 },
  { name: "1366 Б", v: "Б", w: 1366, h: 768 },
  { name: "1366 В", v: "В", w: 1366, h: 768 },
  { name: "1366x641 А", v: "А", w: 1366, h: 641 },
  { name: "768 А", v: "А", w: 768, h: 1024, mobile: true, dpr: 2 },
  { name: "600 А", v: "А", w: 600, h: 960, mobile: true, dpr: 2 },
  { name: "390 А", v: "А", w: 390, h: 844, mobile: true, dpr: 2 },
];

async function run(s) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const prof = mkdtempSync(path.join(os.tmpdir(), "lshot-"));
  const ch = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
    `--window-size=${s.w},${s.h}`, "--hide-scrollbars", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader",
    "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
  let tgt;
  for (let i = 0; i < 100 && !tgt; i++) {
    await sleep(200);
    try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
  }
  const ws = new WebSocket(tgt.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pend = new Map();
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: s.dpr ?? 1, mobile: !!s.mobile });
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(5000);
  const GRID = `document.querySelector('#projects [class*="grid"]')`;
  if (s.v === "Б") await ev(`(() => { const g = ${GRID}; for (const s of ${JSON.stringify(ORDER_B)}) g.append(g.querySelector('a[href="/projects/' + s + '"]')); })()`);
  if (s.v === "В") await ev(`(() => { const st = document.createElement('style'); st.textContent = ${JSON.stringify(CSS_V)}; document.head.append(st); })()`);
  await ev(`document.getElementById('projects').scrollIntoView({behavior:'instant'})`);
  const shot = async (file, clip) => {
    const r = await send("Page.captureScreenshot", clip ? { format: "png", clip: { ...clip, scale: 1 }, captureBeyondViewport: true } : { format: "png" });
    writeFileSync(path.join(OUT, file), Buffer.from(r.result.data, "base64"));
    console.log("shot", file);
  };
  const rect = (sel) => ev(`(() => { const b = ${sel}.getBoundingClientRect(); return { x: b.left, y: b.top + scrollY, width: b.width, height: b.height }; })()`);

  if (s.film && process.env.FILM !== "0") {
    // Кадры каскада: анимации раздела на паузе, время выставляется вручную (кадр = состояние в момент t)
    await sleep(400);
    const n = await ev(`(() => { const a = document.getElementById('projects').getAnimations({ subtree: true }); a.forEach((x) => x.pause()); return a.length; })()`);
    console.log("анимаций на паузе:", n);
    const g = await rect(GRID);
    const clip = { x: g.x - 60, y: g.y - 40, width: g.width + 120, height: g.height + 80 };
    for (const t of [1.0, 1.5, 2.1, 2.7, 3.3, 3.9, 4.6, 5.5]) {
      await ev(`(() => { document.getElementById('projects').getAnimations({ subtree: true }).forEach((x) => (x.currentTime = ${t * 1000})); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()`);
      await shot(`кадр ${s.name} ${t.toFixed(1)} с.png`, clip);
    }
    await ev(`document.getElementById('projects').getAnimations({ subtree: true }).forEach((x) => x.finish())`);
    // снимок с clip за пределами окна сбрасывает прокрутку — вернуться к разделу
    await ev(`document.getElementById('projects').scrollIntoView({behavior:'instant'})`);
    await sleep(3000);
  } else await sleep(12000);

  // Замеры: размер карточки, раскладка, влезает ли раздел в окно
  const m = await ev(`(() => {
    const sec = document.getElementById('projects'), g = ${GRID};
    const cards = [...g.children].map((a) => { const b = a.getBoundingClientRect(); return { slug: a.getAttribute('href').split('/').pop(), x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width) }; });
    const head = sec.querySelector('[class*="head"]').getBoundingClientRect(), gb = g.getBoundingClientRect();
    return { vw: innerWidth, vh: innerHeight, card: cards[0].w, cards, headTop: Math.round(head.top), gridBottom: Math.round(gb.bottom),
      fits: head.top >= 0 && gb.bottom <= innerHeight, sectionH: Math.round(sec.getBoundingClientRect().height) };
  })()`);
  console.log(JSON.stringify({ name: s.name, ...m }));
  if (s.mobile) {
    const r = await rect(`document.getElementById('projects')`);
    await shot(`${s.name}.png`, { x: 0, y: r.y, width: s.w, height: r.height });
  } else await shot(`${s.name}.png`);
  for (const slug of s.hover ?? []) {
    const c = await ev(`(() => { const b = document.querySelector('#projects a[href="/projects/${slug}"]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: c.x, y: c.y });
    await sleep(1200);
    await shot(`${s.name} — под курсором ${slug}.png`);
  }
  if (s.focus) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 });
    await sleep(800);
    await ev(`document.querySelector('#projects a[href="/projects/${s.focus}"]').focus()`);
    await sleep(900);
    const fv = await ev(`document.activeElement.matches(':focus-visible')`);
    console.log("focus-visible:", fv);
    await shot(`${s.name} — фокус с клавиатуры ${s.focus}.png`);
  }
  ws.close();
  ch.kill();
  return { name: s.name, ...m };
}

const only = process.env.ONLY?.split(",");
const all = [];
for (const s of SHOTS) if (!only || only.includes(s.name)) all.push(await run(s));
writeFileSync(path.join(OUT, `замеры${only ? "-" + only.length : ""}.json`), JSON.stringify(all, null, 1));
process.exit(0);
