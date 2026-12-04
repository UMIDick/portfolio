// Снимки главной с вариантами зеркальных значков, без правок сайта: браузер подменяет картинки
// значков Datacentr и Nukus (CDP Fetch) на файлы из папки «иконки».
// node variant-shots.mjs <папка иконок> <папка снимков>   (сайт — http://localhost:3001, собранный)
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [ICONS, OUT] = process.argv.slice(2);
const BASE = "http://localhost:3001";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SITE_ICONS = "C:/Claude/portfolio/site/public/icons";

// Слот «dark» — карточка в покое, «light» — под курсором (так устроен ProjectCards).
const file = (n) => (/-(full|head).png$/.test(n) ? path.join(ICONS, n) : path.join(SITE_ICONS, n));
const VARIANTS = {
  "до": null,
  "а": { dark: "{s}-full.png", light: "{s}-head.png" },
  "б": { dark: "{s}-head.png", light: "{s}-full.png" },
  "в": { dark: "{s}-light.png", light: "{s}-full.png" },
};
const NAMES = {
  "до": "сейчас",
  "а": "вся карточка в цвете",
  "б": "цветная шапка, тело тёмное",
  "в": "тёмная шапка, тело в цвете",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(key, idx) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const prof = mkdtempSync(path.join(os.tmpdir(), "mshot-"));
  const ch = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
    "--window-size=1920,1080", "--hide-scrollbars", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader",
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
  const v = VARIANTS[key];
  let swapped = 0;
  ws.addEventListener("message", async (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Fetch.requestPaused") {
      const url = decodeURIComponent(m.params.request.url);
      const hit = url.match(/\/icons\/(datacentr|nukus)-(dark|light)\.png/);
      if (v && hit) {
        const body = readFileSync(file(v[hit[2]].replace("{s}", hit[1]))).toString("base64");
        swapped++;
        send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200,
          responseHeaders: [{ name: "Content-Type", value: "image/png" }, { name: "Cache-Control", value: "no-store" }], body });
      } else send("Fetch.continueRequest", { requestId: m.params.requestId });
    }
  });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Fetch.enable", { patterns: [{ urlPattern: "*datacentr-*" }, { urlPattern: "*nukus-*" }] });
  await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(5000);
  await ev(`document.getElementById('projects').scrollIntoView({behavior:'instant'})`);
  await sleep(12000);
  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, "base64"));
    console.log("shot", name);
  };
  const label = key === "до" ? "сейчас" : `вариант ${key}`;
  await shot(`${String(idx * 2 + 1).padStart(2, "0")} ${label} — ${NAMES[key]}.png`);
  // Под курсором — Datacentr
  const c = await ev(`(() => { const b = document.querySelector('#projects a[href="/projects/datacentr"]').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: c.x, y: c.y });
  await sleep(1200);
  await shot(`${String(idx * 2 + 2).padStart(2, "0")} ${label} — под курсором Datacentr.png`);
  console.log(key, "подменено картинок:", swapped);
  ws.close();
  ch.kill();
}

const keys = process.env.ONLY ? process.env.ONLY.split(",") : Object.keys(VARIANTS);
for (const k of keys) await run(k, Object.keys(VARIANTS).indexOf(k));
process.exit(0);
