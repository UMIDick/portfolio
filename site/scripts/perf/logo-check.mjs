/**
 * Логотип экрана загрузки прогулки (scripts/walk/logo.mjs):
 *  1) позы — тот же ли знак и то же ли место, что у анимации XONADON: снимки в одинаковые моменты, разница по точкам;
 *  2) съёмка — экран загрузки настоящей прогулки, пока процессор занят: каждый кадр обязан быть одной из поз.
 * node scripts/perf/logo-check.mjs <папка копии> [адрес прогулки для съёмки …]   (LAPTOP=1 | MOBILE=1, HEADLESS=1, CPU=6)
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { launch, out, sleep } from "./driver.mjs";
import { logoFrame, readLogo } from "../walk/logo.mjs";

const [DIR, ...FILM] = process.argv.slice(2);
const XON = process.env.XONADON_DEPLOY ?? "C:/Claude/work/furniture/XONADON/deploy";
const css = readdirSync(path.join(XON, "assets")).filter((f) => f.endsWith(".css")).map((f) => readFileSync(path.join(XON, "assets", f), "utf8")).join("\n");
const mark = readLogo(readFileSync(path.join(XON, "c/nurafshon-rqkxxp/index.html"), "utf8"), css);
const slug = readdirSync(path.join(DIR, "c")).find((f) => /^nurafshon-(?!walk00)/.test(f));
const page = readFileSync(path.join(DIR, "c", slug, "index.html"), "utf8");
const mine = page.match(/<span class="xh-lm xh-lm-loop pf-lm"[\s\S]*?<\/picture><\/span>/)[0];
const file = path.join(DIR, mine.match(/src="([^"]+\.webp)"/)[1]);
const { delay, pages } = await sharp(file, { animated: true }).metadata();
const ends = delay.reduce((a, ms) => [...a, (a.at(-1) ?? 0) + ms], []);

const BG = { r: 246, g: 241, b: 234 };
const raw = (img) => img.flatten({ background: BG }).removeAlpha().raw().toBuffer();
const d = await launch();
if (!FILM.length) {
  const style = page.match(/<style>([\s\S]*?)<\/style><\/head>/)[1];
  const links = [...page.matchAll(/href="(\/assets\/[^"]+\.css)"/g)].map(([, u]) => readFileSync(path.join(DIR, u), "utf8")).join("\n");
  const body = (m) => `<div class="xo-load splash" data-xo-boot><div class="xo-load-c">${m}<div style="height:35px"></div><div class="xo-load-bar"><i></i></div></div></div>`;
  const colors = "html .xo-load .xh-lm.xh-lm-loop{--lm-d:#4a413a;--lm-t:#8f8373;--lm-s:#c99d6a}";
  const show = async (m, img) => {
    await d.evaluate(`document.open(), document.write(${JSON.stringify(`<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>${links}\n${style}\n${colors}</style></head><body>${body(m)}</body></html>`)}), document.close(), 1`);
    if (img) await d.evaluate(`(async () => { const i = document.querySelector(".pf-lm img"); i.closest("picture").querySelector("source").remove(); i.src = ${JSON.stringify(img)}; await i.decode(); document.querySelector(".pf-lm").classList.add("pf-on"); return 1; })()`);
  };
  let size;
  const snap = async () => {
    const img = sharp(Buffer.from((await d.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
    size = await img.metadata();
    return raw(img);
  };
  const diff = (a, b) => { let max = 0, sum = 0, n = 0; for (let i = 0; i < a.length; i++) { const e = Math.abs(a[i] - b[i]); if (e) n++; sum += e; if (e > max) max = e; } return { max, n: n / 3, sum: sum / 3 }; };
  await d.navigate("about:blank");
  await sleep(500);
  let worst = 0;
  for (const t of [0, 560, 700, 900, 1080, 1300, 1500, 1640, 2000, 2320, 2450, 2700, 2900, 3100, 3300, 3440, 3590]) {
    await show(mark.html);
    await d.evaluate(`(document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ${t}; }), 1)`);
    await sleep(60);
    const a = await snap();
    const png = await sharp(file, { page: ends.findIndex((e) => e > t) }).png().toBuffer();
    await show(mine, "data:image/png;base64," + png.toString("base64"));
    await sleep(60);
    const now = await snap();
    if (process.env.SHOT === String(t)) for (const [k, px] of [["xonadon", a], ["site", now]]) await sharp(px, { raw: { width: size.width, height: size.height, channels: 3 } }).png().toFile(out(`logo-${k}-${t}.png`));
    const r = diff(a, now);
    worst = Math.max(worst, r.sum);
    let still = "";
    if (t === 0) { await show(mine.replace(/<picture>[\s\S]*<\/picture>/, "")); await sleep(60); const s = diff(a, await snap()); still = ` · неподвижный знак: точек ${s.n | 0}, сильнейшая ${s.max}`; }
    console.log(`${String(t).padStart(4)} мс: отличаются ${r.n | 0} точек, сильнейшая ${r.max} из 255, в сумме ${(r.sum / 255).toFixed(1)} полных точек${still}`);
  }
} else {
  // Все позы знака на фоне экрана загрузки — с ними сравнивается каждый снятый кадр
  const N = 216, S = 112, T = 130;
  const small = (img) => raw(sharp(img).resize(S, T, { fit: "fill", kernel: "cubic" }));
  const poses = [];
  for (let i = 0; i < N; i++) poses.push(await small(await logoFrame(mark, i / N).extract({ left: 3, top: 1, width: 336, height: 388 }).png().toBuffer()));
  const base = FILM[0].replace(/\/c\/.*/, "/");
  for (const url of FILM) {
    await d.navigate(base + "404.html");
    await sleep(700);
    const shots = [];
    const off = d.on("Page.screencastFrame", (p) => { shots.push({ t: p.metadata.timestamp, data: p.data }); d.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {}); });
    await d.send("Page.startScreencast", { format: "jpeg", quality: 95, everyNthFrame: 1 });
    d.navigate(url).catch(() => {});
    let box = null;
    const start = Date.now();
    while (Date.now() - start < Number(process.env.MS ?? 9000)) {
      const r = box ?? (await Promise.race([d.rect(".xh-lm-loop"), sleep(400)]).catch(() => null));
      if ((r?.w ?? r?.width) > 50) box = r; // экран загрузки ещё скрыт — размера нет
      await sleep(200);
    }
    if (!box) throw new Error("экран загрузки не появился");
    await d.send("Page.stopScreencast");
    if (typeof off === "function") off();
    const vw = await d.evaluate("innerWidth");
    const res = [];
    for (const s of shots) {
      const img = sharp(Buffer.from(s.data, "base64"));
      const m = await img.metadata();
      const k = m.width / vw;
      const w = box.w ?? box.width, h = box.h ?? box.height;
      const left = (box.left ?? box.x - w / 2) * k, top = (box.top ?? box.y - h / 2) * k;
      const px = await small(await img.extract({ left: Math.round(left), top: Math.round(top), width: Math.round(w * k), height: Math.round(h * k) }).png().toBuffer());
      const corner = Math.abs(px[0] - BG.r) + Math.abs(px[1] - BG.g) + Math.abs(px[2] - BG.b);
      let best = 1e9, pose = 0;
      poses.forEach((q, i) => { let e = 0; for (let j = 0; j < q.length && e < best; j++) { const v = Math.abs(q[j] - px[j]); if (v > 40) e += v; } if (e < best) (best = e), (pose = i); });
      res.push({ t: s.t, off: best / 765, pose, corner });
    }
    const seen = res.filter((r) => r.corner < 12);
    // Сдвиг знака на долю точки даёт ровную разницу у всех кадров — считаем от середины; затухание экрана в конце — не в счёт
    const mid = seen.map((r) => r.off).sort((a, b) => a - b)[seen.length >> 1];
    const bad = seen.filter((r) => r.off > mid + 150);
    // Знак обязан двигаться (паузы вверху и внизу — до 0,7 с): сколько самое большее он стоял
    let stop = 0;
    for (let i = 1, from = 0; i < seen.length; i++) if (seen[i].pose !== seen[from].pose) (stop = Math.max(stop, seen[i].t - seen[from].t)), (from = i);
    const name = url.includes("walk00") ? "x" : new URL(url).port;
    console.log(`${url}\n  кадров ${seen.length} из ${res.length}, разных поз ${new Set(seen.map((r) => r.pose)).size}, вне любой позы: ${bad.length} (обычная разница ${mid.toFixed(0)} точек из ${S * T}, худшая ${Math.max(...seen.map((r) => r.off)).toFixed(0)}); дольше всего стоял ${(stop * 1000).toFixed(0)} мс`);
    bad.sort((a, b) => b.off - a.off).slice(0, 3).forEach((r, i) => writeFileSync(out(`logo-${name}-${i}.jpg`), Buffer.from(shots[res.indexOf(r)].data, "base64")));
  }
}
await d.close();
