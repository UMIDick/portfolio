// Снимки сайта: node site-shots.mjs <out-dir>  (сайт на http://127.0.0.1:3011)
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
const OUT = process.argv[2];
const BASE = process.env.BASE ?? "http://127.0.0.1:3011"; // WALK — адрес прогулки (с версией — из c/walk.json)
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9400 + Math.floor(Math.random() * 400);
const prof = mkdtempSync(path.join(os.tmpdir(), "sshot-"));
const ch = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--window-size=1920,1080",
  "--hide-scrollbars", "--ignore-gpu-blocklist", "--disable-backgrounding-occluded-windows",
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
import {readFileSync} from "node:fs";
const DARK=process.argv[3]==="dark";
await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:DARK?"dark":"light"}]});
await view(1600,760,false,1);
await send("Page.addScriptToEvaluateOnNewDocument",{source:`
 if(location.pathname.startsWith('/c/')){window.__L=[];let last=performance.now(),ids=new Map();
 const f=(t)=>{const now=performance.now();const els=[...document.querySelectorAll('.xo-load')].filter(e=>getComputedStyle(e).display!=='none');
  const o=els.map(e=>{if(!ids.has(e))ids.set(e,ids.size+1);const m=e.querySelector('.xh-lm-f');const a=m&&m.getAnimations()[0];return ids.get(e)+':'+(a?Math.round(a.currentTime):'-')+':'+getComputedStyle(e).opacity+':'+(e.querySelector('.xo-load-msg')?.textContent||'')});
  window.__L.push([Math.round(now),Math.round(now-last),o.join(' | ')]);last=now;requestAnimationFrame(f)};requestAnimationFrame(f)}`});
const frames=[];ws.addEventListener("message",(e)=>{const m=JSON.parse(e.data);if(m.method==="Page.screencastFrame"){frames.push([m.params.metadata.timestamp,m.params.data]);send("Page.screencastFrameAck",{sessionId:m.params.sessionId});}});
await send("Page.startScreencast",{format:"jpeg",quality:60,maxWidth:800,maxHeight:380});
await go(process.env.WALK ?? "/c/nurafshon-walk00"); await sleep(+(process.argv[4]||14000));
await send("Page.stopScreencast");
const L=await ev("window.__L"); let prev="";
for(const [t,d,o] of L){const k=o.replace(/:\d+:/g,":");if(d>40||k!==prev)console.log(t,"+"+d,o);prev=k;}
console.log("frames",L.length,"max",Math.max(...L.map(x=>x[1])),"cast",frames.length);
const t0=frames[0][0];const g=frames.map((f,i)=>i?[Math.round((f[0]-frames[i-1][0])*1000),Math.round((f[0]-t0)*1000)]:[0,0]).filter(x=>x[0]>35);console.log("gaps",g.map(x=>x.join("@")).join(" "));const pick=[];for(let s=0;s<9;s+=.2){const f=frames.filter(x=>x[0]-t0<=s).pop();if(f)pick.push(f)}
pick.forEach((f,i)=>writeFileSync(path.join(OUT,"f"+String(i).padStart(2,"0")+".jpg"),Buffer.from(f[1],"base64")));
report("walk");ch.kill();await sleep(400);process.exit(0);
