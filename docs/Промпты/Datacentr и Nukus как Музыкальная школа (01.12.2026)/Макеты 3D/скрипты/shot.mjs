// Снимок страницы превью: node shot.mjs <url> <out.png> [w] [h] — ждёт document.title === "done"
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [url, outFile, w = "1600", h = "1200"] = process.argv.slice(2);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9400 + Math.floor(Math.random() * 400);
const prof = mkdtempSync(path.join(os.tmpdir(), "shot-"));
const ch = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
  `--window-size=${w},${h}`, "--hide-scrollbars", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tgt;
for (let i = 0; i < 100 && !tgt; i++) {
  await sleep(200);
  try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
}
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pend = new Map(); const logs = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === "Runtime.consoleAPICalled") logs.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  if (m.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(m.params.exceptionDetails).slice(0, 400));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url });
let done = false;
for (let i = 0; i < 600 && !done; i++) {
  await sleep(250);
  const r = await send("Runtime.evaluate", { expression: "document.title", returnByValue: true });
  done = r.result?.result?.value === "done";
}
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(outFile, Buffer.from(shot.result.data, "base64"));
console.log(done ? "ok" : "TIMEOUT", outFile, logs.slice(-6).join(" | "));
ch.kill();
await sleep(500);
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
