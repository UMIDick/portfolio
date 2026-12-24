// Снимки сайта: node site-shots.mjs <out-dir>  (сайт на https://umid-shamsiddinov.up.railway.app)
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
const OUT = process.argv[2];
const BASE = "https://umid-shamsiddinov.up.railway.app";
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
let R=new Map(),T0=0;ws.addEventListener("message",(e)=>{const m=JSON.parse(e.data),p=m.params;if(m.method==="Network.requestWillBeSent"){T0||=p.timestamp;R.set(p.requestId,{u:p.request.url.replace(BASE,""),s:p.timestamp-T0});}if(m.method==="Network.loadingFinished"){const r=R.get(p.requestId);if(r){r.b=p.encodedDataLength;r.e=p.timestamp-T0;}}});
await view(1600,760,false,1);
const rep=(n)=>{const a=[...R.values()].filter(r=>r.b);console.log("##",n,"files",a.length,"MB",(a.reduce((s,r)=>s+r.b,0)/1e6).toFixed(1));for(const r of a.sort((x,y)=>y.b-x.b).slice(0,9))console.log("  ",(r.b/1e3|0)+"KB",r.s.toFixed(1)+"-"+r.e.toFixed(1)+"s",r.u.slice(0,90));R=new Map();T0=0;};
await go("/");await sleep(9000);rep("home");await at("#projects",9000);rep("projects");await go("/projects/nurafshon");await sleep(7000);rep("nurafshon");await at("#overview",5000);rep("overview");await go("/c/nurafshon-walk00");await sleep(25000);rep("walk");
ch.kill();process.exit(0);
