/**
 * Картинки отчёта: полосы «худший кадр» и «из чего состоят рывки» → PNG 1080 px шириной (×1,5).
 *   node charts.mjs <описание.json> <папка>
 * Описание — массив картинок: { file, title, sub, kind: "bars" | "stack", unit, target?: {v, name}, series: [названия], rows: [{ name, v: [числа] }], note }.
 * bars — группы полос (серии рядом), stack — одна составная полоса на строку. Цвета — палитра dataviz, тёмный фон.
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const [src, dir] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const nice = (m) => { const p = 10 ** Math.floor(Math.log10(m)); return [0.2, 0.25, 0.5, 1, 2, 2.5, 5].map((k) => k * p).find((s) => m / s <= 5); };
const fmt = (v) => (v >= 10000 ? (v / 1000).toFixed(0) + " тыс." : String(Math.round(v * 10) / 10).replace(".", ","));

for (const c of JSON.parse(readFileSync(src, "utf8"))) {
  const W = 1080, PAD = 56, LAB = c.lab ?? 330, RIGHT = 110;
  const plot = W - PAD * 2 - LAB - RIGHT;
  const sum = (r) => r.v.reduce((a, b) => a + (b ?? 0), 0);
  const max = Math.max(...c.rows.map((r) => (c.kind === "stack" ? sum(r) : Math.max(...r.v.map((x) => x ?? 0)))), c.target?.v ?? 0);
  const st = nice(max); const top = Math.ceil(max / st) * st; const x = (v) => (v / top) * plot;
  const BAR = c.kind === "stack" ? 24 : c.series.length > 1 ? 18 : 22; const GAP = 2; const BAND = (c.kind === "stack" ? BAR : c.series.length * BAR + (c.series.length - 1) * GAP) + (c.gap ?? 26);
  const H = c.rows.length * BAND + 10; const X0 = LAB;
  let s = "";
  for (let v = 0; v <= top + 1e-9; v += st) s += `<line x1="${X0 + x(v)}" x2="${X0 + x(v)}" y1="0" y2="${H}" stroke="${v ? "#2e2e2e" : "#5a5a5a"}"/><text x="${X0 + x(v)}" y="${H + 28}" class="ax" text-anchor="middle">${fmt(v)}</text>`;
  c.rows.forEach((r, i) => {
    const y = i * BAND + (c.gap ?? 26) / 2 + 5; const h = BAND - (c.gap ?? 26);
    s += `<text x="${X0 - 18}" y="${y + h / 2 + 7}" class="lb" text-anchor="end">${esc(r.name)}</text>`;
    const bar = (x0, yy, w, hh, col, end) => (w <= 0 ? "" : end ? `<path d="M${x0} ${yy}h${Math.max(0, w - 4)}q4 0 4 4v${hh - 8}q0 4 -4 4h${-Math.max(0, w - 4)}z" fill="${col}"/>` : `<rect x="${x0}" y="${yy}" width="${w}" height="${hh}" fill="${col}"/>`);
    if (c.kind === "stack") {
      let at = X0; const last = r.v.findLastIndex((v) => v > 0);
      r.v.forEach((v, k) => { if (!v) return; const w = x(v); s += bar(at, y, Math.max(1, w - (k === last ? 0 : GAP)), BAR, COLORS[k], k === last); at += w; });
      s += `<text x="${at + 12}" y="${y + BAR / 2 + 7}" class="vl">${fmt(sum(r))}</text>`;
    } else r.v.forEach((v, k) => { const yy = y + k * (BAR + GAP); if (v == null) return; s += bar(X0, yy, Math.max(3, x(v)), BAR, COLORS[k], true); s += `<text x="${X0 + x(v) + 12}" y="${yy + BAR / 2 + 7}" class="vl">${fmt(v)}</text>`; });
  });
  if (c.target) s += `<line x1="${X0 + x(c.target.v)}" x2="${X0 + x(c.target.v)}" y1="-10" y2="${H}" stroke="#9c9c9c" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${X0 + x(c.target.v) + 8}" y="-14" class="ax">${esc(c.target.name)}</text>`;
  const legend = c.series.length > 1 ? `<div class="lg">${c.series.map((n, k) => `<span><i style="background:${COLORS[k]}"></i>${esc(n)}</span>`).join("")}</div>` : "";
  const html = `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:${W}px;padding:${PAD}px;background:#191919;color:#efefef;font-family:"Segoe UI",sans-serif}h1{font-size:40px;font-weight:600;line-height:1.2}p{font-size:23px;line-height:1.4;color:#9c9c9c;margin-top:12px}.lg{display:flex;flex-wrap:wrap;gap:10px 30px;margin-top:26px;font-size:22px}.lg i{display:inline-block;width:16px;height:16px;border-radius:4px;margin-right:10px;vertical-align:-1px}svg{display:block;margin-top:${c.target ? 56 : 30}px;overflow:visible}.ax{font-size:19px;fill:#9c9c9c}.lb{font-size:23px;fill:#efefef}.vl{font-size:21px;fill:#efefef;font-weight:600}</style>
<h1>${esc(c.title)}</h1><p>${esc(c.sub ?? "")}</p>${legend}<svg width="${W - PAD * 2}" height="${H + 44}">${s}</svg>${c.note ? `<p>${esc(c.note)}</p>` : ""}`;
  const tmp = path.join(os.tmpdir(), `chart-${process.pid}`); mkdirSync(tmp, { recursive: true });
  const page = path.join(tmp, "p.html"); writeFileSync(page, html);
  // Высота по содержимому: сперва оценка по тексту, лишнее обрезает sharp
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${path.join(tmp, "prof")}`, "--force-device-scale-factor=1.5", `--window-size=${W},${H + 620}`, `--screenshot=${path.join(tmp, "p.png")}`, "file:///" + page.replace(/\\/g, "/")], { stdio: "ignore", windowsHide: true });
  const { createRequire } = await import("node:module"); const sharp = createRequire("C:/Claude/portfolio/site/package.json")("sharp");
  const t = await sharp(path.join(tmp, "p.png")).trim({ background: "#191919", threshold: 6 }).toBuffer({ resolveWithObject: true });
  await sharp(t.data).extend({ top: 72, bottom: 72, left: 72, right: Math.max(72, W * 1.5 - t.info.width - 72), background: "#191919" }).png().toFile(path.join(dir, c.file));
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  console.log(c.file);
}
