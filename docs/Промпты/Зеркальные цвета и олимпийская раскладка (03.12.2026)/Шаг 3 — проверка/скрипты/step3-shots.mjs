// Шаг 3: снимки собранного сайта (http://localhost:3001) после внедрения зеркальных значков и раскладки.
// node step3-shots.mjs <папка снимков> <папка кадров>
//   RUN=после — как собрано (по умолчанию); RUN=до — браузер подменяет новые значки Datacentr и Nukus
//   прежними (-head → -dark, -full → -light, CDP Fetch), как было до шага 3.
//   ONLY=home,datacentr,nukus,school,tower,flat — только эти сценарии.
// Переходы «главная → проект → главная» пишутся экранной записью (Page.startScreencast): кадры
// с отметкой времени от нажатия — в <папка кадров>/<run> <slug> open|close/NNNNN.jpg (их собирает в листы
// filmstrip.py).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [OUT, FRAMES] = process.argv.slice(2);
const RUN = process.env.RUN ?? "после";
const BASE = "http://localhost:3001";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ICONS = "C:/Claude/portfolio/site/public/icons";
const W = 1920, H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
mkdirSync(FRAMES, { recursive: true });

async function browser() {
  const port = 9400 + Math.floor(Math.random() * 400);
  const prof = mkdtempSync(path.join(os.tmpdir(), "s3shot-"));
  // HEADED=1 — обычное окно Chrome с видеокартой (как scripts/perf/driver.mjs); без него — headless,
  // где WebGL рисует программный SwiftShader и первые кадры 3D-макета приходят с паузой
  const mode = process.env.HEADED
    ? ["--window-position=0,0", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
       "--force-device-scale-factor=1", "--disable-background-timer-throttling", "--disable-features=CalculateNativeWinOcclusion"]
    : ["--headless=new", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"];
  const ch = spawn(CHROME, [...mode, `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
    `--window-size=${W},${H}`, "--hide-scrollbars",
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
  let rec = null; // { dir, t0, n }
  let swapped = 0;
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Page.screencastFrame") {
      send("Page.screencastFrameAck", { sessionId: m.params.sessionId });
      if (rec) {
        const t = Math.round(m.params.metadata.timestamp * 1000 - rec.t0);
        writeFileSync(path.join(rec.dir, `${String(Math.max(0, t)).padStart(5, "0")}.jpg`), Buffer.from(m.params.data, "base64"));
        rec.n++;
      }
    }
    if (m.method === "Fetch.requestPaused") {
      const url = decodeURIComponent(m.params.request.url);
      const hit = url.match(/\/icons\/(datacentr|nukus)-(head|full)\.png/);
      if (hit) {
        const old = hit[2] === "head" ? "dark" : "light";
        const body = readFileSync(path.join(ICONS, `${hit[1]}-${old}.png`)).toString("base64");
        swapped++;
        send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200,
          responseHeaders: [{ name: "Content-Type", value: "image/png" }, { name: "Cache-Control", value: "no-store" }], body });
      } else send("Fetch.continueRequest", { requestId: m.params.requestId });
    }
  });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  console.log("WebGL:", await ev(`(() => { const g = document.createElement('canvas').getContext('webgl2');
    const i = g && g.getExtension('WEBGL_debug_renderer_info'); return i ? g.getParameter(i.UNMASKED_RENDERER_WEBGL) : String(!!g); })()`));
  if (RUN === "до") {
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Fetch.enable", { patterns: [{ urlPattern: "*datacentr-*" }, { urlPattern: "*nukus-*" }] });
  }
  const shot = async (file) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(OUT, file), Buffer.from(r.result.data, "base64"));
    console.log("shot", file);
  };
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
  const click = async (x, y) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); };
  const center = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null;
    const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  const record = async (name, ms, act) => {
    const dir = path.join(FRAMES, name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    await send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
    await sleep(300);
    rec = { dir, t0: Date.now(), n: 0 };
    // Момент, когда 3D-макет сменил плоскую иконку (ProjectModel ставит data-model="on"), — по тем же часам,
    // что и отметки кадров: страница пишет Date.now(), запись считает от rec.t0
    await ev(`window.__modelOn = 0; new MutationObserver((l, o) => { if (document.querySelector('[data-model="on"]:not(.gpu-warm *)')) { window.__modelOn = Date.now(); o.disconnect(); } })
      .observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-model"] }); 1`);
    await act();
    await sleep(ms);
    await send("Page.stopScreencast");
    const on = await ev("window.__modelOn || 0");
    const meta = { modelOn: on ? on - rec.t0 : null };
    writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta));
    console.log("кадров", name, rec.n, "3D с", meta.modelOn, "мс");
    rec = null;
  };
  const close = () => { ws.close(); ch.kill(); };
  return { send, ev, shot, mouse, click, center, record, close, swapped: () => swapped };
}

const home = async (b) => {
  await b.send("Page.navigate", { url: BASE + "/" });
  await sleep(5000);
  await b.ev(`document.getElementById('projects').scrollIntoView({behavior:'instant'})`);
  await sleep(12000);
};

const runs = {
  async home() {
    const b = await browser();
    await home(b);
    await b.shot(`${RUN} главная 1920.png`);
    for (const slug of ["datacentr", "nukus"]) {
      const c = await b.center(`#projects a[href="/projects/${slug}"]`);
      await b.mouse("mouseMoved", c.x, c.y);
      await sleep(1200);
      await b.shot(`${RUN} главная — под курсором ${slug}.png`);
    }
    b.close();
  },
};

for (const slug of ["datacentr", "nukus", "school", "tower", "flat"]) {
  runs[slug] = async () => {
    const b = await browser();
    await home(b);
    const c = await b.center(`#projects a[href="/projects/${slug}"]`);
    await b.mouse("mouseMoved", c.x, c.y);
    await sleep(1500);
    const film = slug === "datacentr" || slug === "nukus";
    if (film) await b.record(`${RUN} ${slug} open`, 9000, () => b.click(c.x, c.y));
    else { await b.click(c.x, c.y); await sleep(9000); }
    await b.mouse("mouseMoved", 5, 5);
    await sleep(1500);
    await b.shot(`${RUN} ${slug} — страница.png`);
    // Второй экран: планшет и соседи
    await b.ev(`document.getElementById('overview').scrollIntoView({behavior:'instant'})`);
    await sleep(4000);
    await b.shot(`${RUN} ${slug} — обложка и соседи.png`);
    await b.ev(`scrollTo({top: 0, behavior: 'instant'})`);
    await sleep(2500);
    const back = await b.center(`a[data-nav="proj-close"]`);
    if (film) await b.record(`${RUN} ${slug} close`, 5000, () => b.click(back.x, back.y));
    else { await b.click(back.x, back.y); await sleep(5000); }
    await b.mouse("mouseMoved", 5, 5);
    await sleep(800);
    await b.shot(`${RUN} ${slug} — возврат на главную.png`);
    const st = await b.ev(`({ path: location.pathname + location.hash, reveal: [...document.querySelectorAll("[data-stagger]")].filter((e) => !e.closest(".gpu-warm")).map((e) => e.dataset.reveal) })`);
    console.log(slug, "возврат:", JSON.stringify(st), "подменено значков:", b.swapped());
    b.close();
  };
}

const only = process.env.ONLY?.split(",") ?? Object.keys(runs);
for (const k of only) await runs[k]();
process.exit(0);
