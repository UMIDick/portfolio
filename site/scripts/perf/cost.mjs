/**
 * Что работает постоянно, когда посетитель просто смотрит на экран (в покое, SECS секунд на экран):
 * циклы requestAnimationFrame и кто их крутит, вызовы отрисовки WebGL, идущие CSS-анимации (и сколько
 * из них вне окна), работа главного потока, загрузка видеокарты процессом Chrome (счётчик Windows).
 * ABLATE=1 — на каждом экране по очереди выключить размытие стекла, тени, свечение фона, 3D-холст
 * и снова измерить видеокарту: видно, сколько стоит каждый эффект.
 *   LAPTOP=1 | MOBILE=1, GPU=low (рекомендуется — встроенная видеокарта), SCREENS=home|project, HEADLESS=1.
 * Пишет JSON (JSON=<файл>, по умолчанию .perf/cost.json).
 */
import { execFile } from "node:child_process";
import { writeFileSync } from "node:fs";
import { launch, sleep, out, MOBILE, LAPTOP } from "./driver.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const SECS = Number(process.env.SECS ?? 3);
const PORT = Number(process.env.PORT ?? 9333);
const which = process.env.SCREENS ?? "home,project";
const d = await launch();
const { evaluate } = d;

await d.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const c = (window.__cost = { raf: {}, draws: 0, tris: 0, clears: 0 });
    const keys = new WeakMap(); const orig = window.requestAnimationFrame;
    window.requestAnimationFrame = (cb) => {
      let k = keys.get(cb);
      if (!k) { k = ((new Error().stack || "").split("\\n").slice(2, 4).map((s) => (s.match(/at (.*)/)?.[1] ?? "").replace(/https?:.*\\/([^/]+):\\d+:(\\d+)\\)?/, "$1:$2")).join(" < ")) || "?"; keys.set(cb, k); }
      return orig((t) => { c.raf[k] = (c.raf[k] || 0) + 1; cb(t); });
    };
    for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype]) if (P) {
      const de = P.drawElements, da = P.drawArrays;
      P.drawElements = function (m, n, ...r) { c.draws++; c.tris += m === 4 ? n / 3 : 0; return de.call(this, m, n, ...r); };
      P.drawArrays = function (m, f, n) { c.draws++; c.tris += m === 4 ? n / 3 : 0; return da.call(this, m, f, n); };
    }
  })();`,
});
await d.send("Performance.enable");

/** PID видеопроцесса этого Chrome — из браузерного адреса CDP. */
const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
const bws = new WebSocket(webSocketDebuggerUrl);
await new Promise((r) => (bws.onopen = r));
const gpuPid = await new Promise((r) => {
  bws.onmessage = (m) => r(JSON.parse(m.data).result.processInfo.find((p) => p.type === "GPU")?.id);
  bws.send(JSON.stringify({ id: 1, method: "SystemInfo.getProcessInfo" }));
});
bws.close();
/** Загрузка видеокарты этим Chrome, % (3D-движок, среднее за n секунд). */
const gpuLoad = (n) =>
  new Promise((r) =>
    execFile(
      "powershell",
      ["-NoProfile", "-Command", `$s=(Get-Counter '\\GPU Engine(pid_${gpuPid}_*engtype_3D)\\Utilization Percentage' -SampleInterval 1 -MaxSamples ${n} -ErrorAction SilentlyContinue); ($s | % { ($_.CounterSamples | Measure-Object CookedValue -Sum).Sum } | Measure-Object -Average).Average.ToString([cultureinfo]::InvariantCulture)`],
      { windowsHide: true },
      (e, so) => r(so ? +(+so.trim().split(/\s+/).pop()).toFixed(1) : null),
    ),
  );
const metrics = async () => Object.fromEntries((await d.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

const ABL = {
  "без размытия стекла": "*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}",
  "без теней": "*{box-shadow:none!important}",
  "без свечения фона": "body::before,body::after{display:none!important}",
  "свечение стоит": "body::before,body::after{animation:none!important}",
  "без 3D-холста": "canvas{display:none!important}",
};
const results = [];
const measure = async (name) => {
  const a = await metrics();
  const c0 = JSON.parse(await evaluate("JSON.stringify(window.__cost)"));
  const gpu = await gpuLoad(SECS);
  const b = await metrics();
  const c1 = JSON.parse(await evaluate("JSON.stringify(window.__cost)"));
  const sec = b.Timestamp - a.Timestamp;
  const per = (k) => +((b[k] - a[k]) / sec).toFixed(1);
  const anim = JSON.parse(
    await evaluate(`JSON.stringify(document.getAnimations().filter((x) => x.playState === "running").map((x) => { const e = x.effect?.target; const r = e?.getBoundingClientRect?.();
      return { n: x.animationName ?? x.transitionProperty ?? "?", p: x.effect?.pseudoElement ?? "", inf: x.effect?.getTiming().iterations === Infinity, off: r ? r.bottom < 0 || r.top > innerHeight || !r.width : false }; }))`),
  );
  const r = {
    screen: name,
    gpu,
    main: +(((b.TaskDuration - a.TaskDuration) / sec) * 100).toFixed(1),
    script: +(((b.ScriptDuration - a.ScriptDuration) / sec) * 100).toFixed(1),
    recalcPerSec: per("RecalcStyleCount"),
    layoutPerSec: per("LayoutCount"),
    raf: Object.fromEntries(Object.entries(c1.raf).map(([k, v]) => [k, Math.round((v - (c0.raf[k] ?? 0)) / sec)]).filter(([, v]) => v > 0)),
    drawsPerSec: Math.round((c1.draws - c0.draws) / sec),
    mTrisPerSec: +((c1.tris - c0.tris) / sec / 1e6).toFixed(1),
    anims: anim.map((x) => `${x.n}${x.p}${x.inf ? " ∞" : ""}${x.off ? " (вне окна)" : ""}`),
  };
  if (process.env.ABLATE) {
    r.ablate = {};
    for (const [k, css] of Object.entries(ABL)) {
      await evaluate(`(() => { const s = document.createElement("style"); s.id = "abl"; s.textContent = ${JSON.stringify(css)}; document.head.append(s); return 1; })()`);
      await sleep(400);
      r.ablate[k] = await gpuLoad(2);
      await evaluate(`document.getElementById("abl").remove(), 1`);
    }
  }
  results.push(r);
  console.log(`${name.padEnd(26)} видеокарта ${String(gpu).padStart(5)} %  главный поток ${String(r.main).padStart(5)} %  WebGL ${r.drawsPerSec} вызовов/с, ${r.mTrisPerSec} млн тр./с  стили ${r.recalcPerSec}/с  rAF ${JSON.stringify(r.raf)}  анимации: ${r.anims.join(", ") || "нет"}${r.ablate ? "\n      " + Object.entries(r.ablate).map(([k, v]) => `${k} ${v}`).join(" · ") : ""}`);
};
const to = (sel) => evaluate(`document.documentElement.style.scrollBehavior = "auto", ${sel ? `document.querySelector(${JSON.stringify(sel)}).scrollIntoView()` : "window.scrollTo(0, 0)"}, 1`);

if (which.includes("home")) {
  await d.navigate(BASE + "/");
  await sleep(9000); // интро и прогрев доиграли
  await measure("главная: обложка");
  await to("#resume");
  await sleep(4500);
  await measure("резюме");
  await to("#projects");
  await sleep(9000);
  await measure("проекты");
  await to("#contacts");
  await sleep(3500);
  await measure("контакты");
}
if (which.includes("project")) {
  await d.navigate(BASE + "/projects/" + (process.env.SLUG ?? "nurafshon"));
  await sleep(9000);
  await measure("проект: первый экран");
  await to("#overview");
  await sleep(3000);
  await measure("проект: второй экран");
}
writeFileSync(process.env.JSON ?? out("cost.json"), JSON.stringify({ profile: MOBILE ? "телефон" : LAPTOP ? "ноутбук" : "ПК", gpu: process.env.GPU ?? "main", results }, null, 1));
await d.close();
