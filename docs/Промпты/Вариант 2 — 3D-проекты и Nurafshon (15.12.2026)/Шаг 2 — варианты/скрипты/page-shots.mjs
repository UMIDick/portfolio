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
const report = (label) => { console.log(label, logs.length ? "\n  " + logs.join("\n  ") : "— без ошибок"); logs.length = 0; };
// Шаг 2 Nurafshon: страница проекта — первый экран (макет собран) и второй (планшет)
await view(1920, 1080);
await go("/projects/nurafshon"); await sleep(9000); report("страница");
await shot("04 страница Nurafshon — первый экран.jpg");
await go("/projects/nurafshon#overview"); await sleep(3500); report("overview");
await shot("05 страница Nurafshon — планшет.jpg");
ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
