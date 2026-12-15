// Проверка вёрстки сайта в разных размерах окна через Chrome DevTools Protocol (без пакетов).
// node cdp-check.mjs <chrome.exe> <outDir>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const [, , chromePath, outDir] = process.argv;
mkdirSync(outDir, { recursive: true });
const port = 9333;
const proc = spawn(chromePath, [
  "--headless=new", `--remote-debugging-port=${port}`, "--hide-scrollbars", "--enable-unsafe-swiftshader",
  `--user-data-dir=${outDir}\\profile`, "--window-size=1280,800", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = list.find((t) => t.type === "page");
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
  } catch {}
  await sleep(300);
}
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

// Размеры окна (CSS px): типичные ноутбуки/мониторы с учётом панелей браузера.
const sizes = [
  [1280, 548, "acer150"], [1536, 700, "fhd125"], [1366, 620, "hd"], [1440, 760, "mac"],
  [1920, 950, "fhd100"], [2560, 1300, "qhd"], [1024, 640, "small"], [900, 520, "narrow-low"],
];
const only = (process.env.SIZES || "").split(",").filter(Boolean);
if (only.length) sizes.splice(0, sizes.length, ...sizes.filter((x) => only.includes(x[2])));
const pages = process.env.PAGES ? process.env.PAGES.split(",") : ["/", "/projects/flat", "/projects/school", "/projects/tower", "/projects/datacentr", "/projects/nukus"];

const probe = `(async () => {
  const H = innerHeight, W = innerWidth, out = [];
  if (document.documentElement.scrollWidth > W + 1) out.push("горизонтальная прокрутка: " + document.documentElement.scrollWidth);
  const screens = [...document.querySelectorAll("[data-screen]")];
  const only = window.__probeScreen;
  for (const s of screens) {
    if (only !== undefined && screens.indexOf(s) !== only) continue;
    const r = s.getBoundingClientRect();
    const name = s.id || s.className.toString().slice(0, 40);
    // высота содержимого: максимум низа потомков
    let bottom = r.top, top = r.bottom;
    s.querySelectorAll("*").forEach((el) => {
      const cs = getComputedStyle(el); if (cs.position === "fixed" || cs.display === "none" || cs.visibility === "hidden") return;
      const b = el.getBoundingClientRect(); if (!b.width || !b.height) return;
      const clip = el.closest("[data-sheets-panel]");
      const cb = clip && clip !== el ? clip.getBoundingClientRect() : null;
      bottom = Math.max(bottom, cb ? Math.min(b.bottom, cb.bottom) : b.bottom); top = Math.min(top, cb ? Math.max(b.top, cb.top) : b.top);
    });
    out.push(name + ": экран " + Math.round(r.height) + ", содержимое " + Math.round(top - r.top) + ".." + Math.round(bottom - r.top) + (bottom - r.top > H + 1 ? "  ⚠ НЕ ВЛЕЗАЕТ" : ""));
  }
  for (const pn of document.querySelectorAll("[data-sheets-panel]")) {
    const pb = pn.getBoundingClientRect().bottom, inner = [...pn.querySelectorAll("li")].map((li) => li.getBoundingClientRect().bottom);
    if (inner.length && Math.max(...inner) > pb + 0.5) out.push("⚠ листы обрезаны панелью на " + Math.round(Math.max(...inner) - pb) + " px");
  }
  const fit = [...document.querySelectorAll("[data-fit]")].map((s) => s.firstElementChild?.style.zoom || "1");
  if (fit.length) out.push("zoom резюме: " + fit.join(","));
  return out.join("\\n");
})()`;

const report = [];
for (const [w, h, tag] of sizes) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  for (const p of pages) {
    await send("Page.navigate", { url: (process.env.BASE || "http://localhost:3000") + p });
    await sleep(p === "/" ? 6000 : 4000);
    report.push(`== ${tag} ${w}x${h} ${p}`);
    // снимки всех экранов
    const n = await evalJs(`document.querySelectorAll("[data-screen]").length`);
    for (let i = 0; i < n; i++) {
      await evalJs(`(()=>{const s=document.querySelectorAll("[data-screen]")[${i}]; scrollTo(0, s.getBoundingClientRect().top + scrollY); return 1})()`);
      const sid = await evalJs(`document.querySelectorAll("[data-screen]")[${i}].id`);
      await sleep(i ? (sid === "projects" ? 8000 : 3500) : 1500);
      // кнопка-стрелка (fixed) не должна закрывать карточки, макет, листы, планшет
      const hit = await evalJs(`(() => {
        const ctas = [...document.querySelectorAll('a[class*="cta"]')].filter((a) => getComputedStyle(a).position === "fixed" && a.getBoundingClientRect().width);
        const sel = '#projects a[data-nav="proj-open"], [class*="cap"], [class*="coverStage"], [data-sheets-panel], [class*="posterWrap"], [class*="neighbour"], [data-screen] h1, [data-screen] h2, [data-screen] p';
        const res = [];
        for (const c of ctas) {
          const r = c.getBoundingClientRect();
          const shown = !c.hasAttribute("data-hidden") && getComputedStyle(c).opacity !== "0";
          for (const e of document.querySelectorAll(sel)) {
            if (c.contains(e)) continue;
            const b0 = e.getBoundingClientRect(), pn = e.closest("[data-sheets-panel]"), pc = pn && pn !== e ? pn.getBoundingClientRect() : null;
            const b = pc ? { left: Math.max(b0.left, pc.left), right: Math.min(b0.right, pc.right), top: Math.max(b0.top, pc.top), bottom: Math.min(b0.bottom, pc.bottom) } : b0;
            b.width = b.right - b.left; b.height = b.bottom - b.top;
            if (b.width > 0 && b.height > 0 && b.width && b.height && b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1 && b.bottom > 0 && b.top < innerHeight)
              res.push((shown ? "" : "(скрыта) ") + (e.id || e.getAttribute("href") || e.tagName + "." + e.className.toString().split(" ")[0].slice(-30)));
          }
        }
        const live = document.querySelectorAll('#projects a[data-live]').length;
        return (res.length ? "⚠ стрелка над: " + [...new Set(res)].join(", ") : "") + (live ? " [3D живых: " + live + "]" : "");
      })()`);
      await evalJs(`window.__probeScreen = ${i}`);
      const res = await evalJs(probe);
      report.push(res + (hit ? `\n   экран ${i} (${sid}): ${hit}` : ""));
      const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 60 });
      writeFileSync(`${outDir}\\${tag}${p.replace(/\//g, "_") || "_"}-${i}.jpg`, Buffer.from(shot.result.data, "base64"));
    }
  }
}
writeFileSync(`${outDir}\\report.txt`, report.join("\n\n"), "utf8");
console.log(report.join("\n\n"));
ws.close(); proc.kill();
process.exit(0);
