// Снимки сайта: node site-shots.mjs <out-dir>  (сайт на http://127.0.0.1:3011)
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
const OUT = process.argv[2];
const BASE = "http://127.0.0.1:3011";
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
const at=async(s,w)=>{await ev(`document.documentElement.style.scrollBehavior='auto';document.querySelector('${s}').scrollIntoView();0`);await sleep(w);};
await view(1600,760,false,1.25);
await go("/"); await sleep(2500); console.log(await ev(`[...document.querySelectorAll('section')].map(s=>s.id).join()`));
await at("#projects",16000); await shot("h4.jpg",{quality:92});
const b=JSON.parse(await ev(`JSON.stringify((r=>[r.x+r.width/2,r.y+r.height/2])(document.querySelector('a[href="/projects/datacentr"]').getBoundingClientRect()))`));
await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:b[0],y:b[1]}); await sleep(2500); await shot("h4h.jpg",{quality:92});
await at("#contacts",5000); await shot("c4.jpg",{quality:92}); report("home");
for (const s of ["datacentr","nukus"]) { await go("/projects/"+s); await sleep(9000); await shot(s+"1.jpg",{quality:92}); await at("#overview",3000); await shot(s+"2.jpg",{quality:92}); report(s); }
await view(390,844,true,2); await go("/"); await sleep(2000); await at("#projects",6000); await shot("h4m.jpg");
ch.kill(); await sleep(500); process.exit(0);
