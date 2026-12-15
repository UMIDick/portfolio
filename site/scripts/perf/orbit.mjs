/**
 * 3D-макеты на главной (ProjectOrbit, вариант 2): экран проектов — скриншот, кадры в секунду,
 * время загрузки макетов; по желанию — видео (кадры screencast) и переход «карточка → проект → назад».
 *   VW, VH, DPR — окно (по умолчанию 1920×1080, 1); SHOT=<file.png> — скриншот экрана проектов;
 *   SECS — сколько мерить кадры, с (8); HOVER=1 — во время замера навести на карточку;
 *   VIDEO=<папка> — кадры видео (jpeg + frames.json), FFMPEG=<exe> — сразу собрать <папка>.mp4;
 *   NAV=1 — нажать на карточку, дождаться страницы проекта, вернуться «← Портфолио» (кадры перехода);
 *   CARD — номер карточки для NAV (0 — первая; порядок — site.json → projectsIntro.order);
 *   FLAT=1 — без 3D (плоские карточки варианта 1, для сравнения); STAY — сколько пробыть на резюме, мс (1600);
 *   REDUCED=1 — prefers-reduced-motion; COLD=1 — чистый профиль; BASE — адрес (http://localhost:3001).
 * Окно — обычный Chrome (не headless): WebGL на видеокарте. Итог — в консоль и .perf/orbit.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { launch, sleep, out } from "./driver.mjs";

const BASE = process.env.BASE ?? "http://localhost:3001";
const VW = Number(process.env.VW ?? 1920);
const VH = Number(process.env.VH ?? 1080);
const DPR = Number(process.env.DPR ?? 1);
const SECS = Number(process.env.SECS ?? 8);

const d = await launch({ port: 9334 });
const errors = [];
d.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
d.on("Runtime.consoleAPICalled", (p) => {
  if (p.type === "error" || p.type === "warning") errors.push(p.args.map((a) => a.value ?? a.description).join(" "));
});
await d.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DPR, mobile: false });
if (process.env.REDUCED) await d.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await d.navigate(BASE + (process.env.FLAT ? "/?flat" : "/"));
await sleep(3200);
// Интро → резюме → проекты (ScreenPager листает колесом)
await d.wheel(VW / 2, VH / 2, 120);
await sleep(Number(process.env.STAY ?? 1600));
if (process.env.DEBUG) console.log("на резюме:", await d.evaluate(`JSON.stringify({ stage: window.__orbitStats?.stage, load: window.__orbitStats?.load, now: Math.round(performance.now()) })`));
await d.wheel(VW / 2, VH / 2, 120);
const atProjects = await d.evaluate("performance.now()");

const live = () => d.evaluate(`document.querySelectorAll('#projects a[data-live]').length`);
const total = await d.evaluate(`document.querySelectorAll('#projects a[data-nav="proj-open"]').length`);
let allLiveAt = null;
for (let i = 0; i < (process.env.FLAT || VW <= 760 ? 0 : 160); i++) {
  if ((await live()) === total) {
    allLiveAt = await d.evaluate("performance.now()");
    break;
  }
  if (process.env.DEBUG && i % 8 === 0)
    console.log(i, await d.evaluate(`JSON.stringify({ stage: window.__orbitStats?.stage, busy: window.__orbitStats?.busy, now: Math.round(performance.now()),
      res: performance.getEntriesByType('resource').filter((r) => /model|plate/.test(r.name)).map((r) => r.name.split('/').slice(-2).join('/') + ' ' + Math.round(r.responseEnd)) })`));
  await sleep(250);
}
// Оживание (укладка + печать ≈ 2,9 с) доигрывает
await sleep(3200);

const center = (i) =>
  d.evaluate(`(() => { const a = document.querySelectorAll('#projects a[data-nav="proj-open"]')[${i}];
    const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);

if (process.env.SHOT) {
  const { data } = await d.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(process.env.SHOT, Buffer.from(data, "base64"));
}

// ── Видео: кадры компоновщика ──
let frames = [];
const videoDir = process.env.VIDEO;
if (videoDir) {
  mkdirSync(videoDir, { recursive: true });
  d.on("Page.screencastFrame", (p) => {
    frames.push({ t: p.metadata.timestamp, data: p.data });
    void d.send("Page.screencastFrameAck", { sessionId: p.sessionId });
  });
  await d.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: VW * DPR, maxHeight: VH * DPR, everyNthFrame: 1 });
}

// ── Кадры в секунду: rAF страницы и кадры холста ──
await d.evaluate(`(() => {
  const s = window.__orbitStats ?? { frames: 0, drawMs: 0 }; window.__fps = { t: [], f0: s.frames, d0: s.drawMs };
  const loop = (t) => { window.__fps.t.push(t); if (!window.__fps.stop) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
})()`);
if (process.env.HOVER) {
  await sleep((SECS * 1000) / 3);
  const c = await center(1);
  for (let k = 0; k <= 10; k++) await d.move(VW / 2 + ((c.x - VW / 2) * k) / 10, VH - 40 + ((c.y - VH + 40) * k) / 10), await sleep(25);
  await sleep((SECS * 1000) / 3);
  for (let k = 0; k <= 10; k++) await d.move(c.x, c.y + (k * VH) / 20), await sleep(25);
  await sleep((SECS * 1000) / 3 - 550);
} else await sleep(SECS * 1000);
const fps = await d.evaluate(`(() => {
  window.__fps.stop = true; const t = window.__fps.t; const s = window.__orbitStats ?? { frames: 0, drawMs: 0 };
  const gaps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
  const sum = gaps.reduce((a, b) => a + b, 0);
  return { frames: gaps.length, fps: +(1000 * gaps.length / sum).toFixed(1),
    p50: +gaps[Math.floor(gaps.length * 0.5)].toFixed(1), p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1),
    max: +gaps[gaps.length - 1].toFixed(1), over25: gaps.filter((g) => g > 25).length,
    draws: s.frames - window.__fps.f0, drawsPerSec: +(1000 * (s.frames - window.__fps.f0) / (t[t.length - 1] - t[0])).toFixed(1), drawMsAvg: +((s.drawMs - window.__fps.d0) / Math.max(1, s.frames - window.__fps.f0)).toFixed(2) };
})()`);
if (videoDir) {
  await d.send("Page.stopScreencast");
  frames.forEach((f, i) => writeFileSync(path.join(videoDir, `f${String(i).padStart(4, "0")}.jpg`), Buffer.from(f.data, "base64")));
  const list = frames.map((f, i) => {
    const next = frames[i + 1]?.t ?? f.t + 1 / 60;
    return `file 'f${String(i).padStart(4, "0")}.jpg'\nduration ${(next - f.t).toFixed(4)}`;
  });
  writeFileSync(path.join(videoDir, "frames.txt"), list.join("\n") + "\n");
  if (process.env.FFMPEG) {
    const mp4 = videoDir.replace(/[\\/]+$/, "") + ".mp4";
    const r = spawnSync(
      process.env.FFMPEG,
      ["-y", "-f", "concat", "-safe", "0", "-i", "frames.txt", "-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", mp4],
      { cwd: videoDir, encoding: "utf8" },
    );
    if (r.status !== 0) console.log("ffmpeg:", r.stderr.slice(-500));
    else console.log("видео:", mp4, frames.length, "кадров");
  }
  frames = [];
}

const stats = (await d.evaluate("window.__orbitStats ?? null")) ?? { load: {}, dpr: 0 };
const result = {
  viewport: `${VW}×${VH}@${DPR}`,
  cards: total,
  liveAfterMs: allLiveAt ? Math.round(allLiveAt - atProjects) : null,
  loadMs: stats.load,
  fps,
  dprScale: stats.dpr,
  stage: stats.stage,
};

// ── Переход: карточка → проект → «← Портфолио» ──
if (process.env.NAV) {
  const c = await center(Number(process.env.CARD ?? 0));
  await d.move(c.x, c.y);
  await sleep(400);
  await d.evaluate(`(() => { window.__nav = []; let last = performance.now();
    const loop = (t) => { window.__nav.push([t, t - last]); last = t; if (t - (window.__navStart ??= t) < 10500) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    document.addEventListener('click', () => { window.__navClick = performance.now(); }, { capture: true, once: true }); })()`);
  // NAVVIDEO=<папка> — кадры перехода (screencast), как VIDEO
  const navDir = process.env.NAVVIDEO;
  const navFrames = [];
  if (navDir) {
    mkdirSync(navDir, { recursive: true });
    d.on("Page.screencastFrame", (p) => {
      navFrames.push({ t: p.metadata.timestamp, data: p.data });
      void d.send("Page.screencastFrameAck", { sessionId: p.sessionId });
    });
    await d.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: VW * DPR, maxHeight: VH * DPR, everyNthFrame: 1 });
  }
  await d.click(c.x, c.y);
  await sleep(4500);
  const url = await d.evaluate("location.pathname");
  const back = await d.rect('a[data-nav="proj-close"]');
  const backAt = await d.evaluate("performance.now() - (window.__navClick ?? 0)");
  if (back) await d.click(back.x, back.y);
  const backT = Date.now();
  let liveBack = null;
  await sleep(1500);
  for (let i = 0; i < 40 && liveBack === null; i++) {
    if ((await live().catch(() => 0)) === total) liveBack = Date.now() - backT;
    else await sleep(150);
  }
  await sleep(Math.max(0, 6500 - (Date.now() - backT)));
  result.allLiveAfterBackClickMs = liveBack;
  if (navDir) {
    await d.send("Page.stopScreencast");
    navFrames.forEach((f, i) => writeFileSync(path.join(navDir, `n${String(i).padStart(4, "0")}.jpg`), Buffer.from(f.data, "base64")));
    writeFileSync(path.join(navDir, "frames.json"), JSON.stringify(navFrames.map((f) => f.t)));
  }
  result.backClickAt = Math.round(backAt);
  const nav = await d.evaluate(`(() => { const g = window.__nav.slice(1); const c0 = window.__navClick ?? 0;
    return { frames: g.length, over34: g.filter(([, x]) => x > 34).map(([t, x]) => Math.round(x) + '@' + Math.round(t - c0)) }; })()`);
  result.navLoaf = await d.evaluate(`(() => { const c0 = window.__navClick ?? 0; return window.__prof.loaf
    .filter((l) => l.start > c0 - 50 && l.start < c0 + 1500 && l.dur > 50)
    .map((l) => ({ at: Math.round(l.start - c0), dur: Math.round(l.dur), block: Math.round(l.block), render: Math.round(l.render), sl: Math.round(l.styleLayout),
      scripts: l.scripts.filter((s) => s.dur > 5).map((s) => s.name + ' ' + s.src + ':' + s.fn + ' ' + Math.round(s.dur)) })); })()`);
  result.nav = { opened: url, backAt: await d.evaluate("location.pathname + location.hash"), liveAfterReturn: await live(), ...nav };
}

result.errors = errors.slice(0, 10);
writeFileSync(out("orbit.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
d.close();
