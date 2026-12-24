// Проверка гипотез без правки сайта: подмена в браузере → открытие проекта и возврат ×3, медианы
// node exp.mjs <вариант,вариант>; LAPTOP=1|MOBILE=1
const V = (process.argv[2] ?? "").split(",").filter(Boolean);
const { launch, sleep, MOBILE } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const d = await launch();
const inj = [];
const css = [];
if (V.includes("cv")) css.push(`[data-screen]{content-visibility:auto;contain-intrinsic-size:auto 100svh}`);
if (V.includes("nohas")) inj.push(`{ const o = CSSStyleSheet.prototype; addEventListener("DOMContentLoaded", () => { for (const s of document.styleSheets) try { for (let i = s.cssRules.length - 1; i >= 0; i--) if (/:has\\(/.test(s.cssRules[i].selectorText ?? "")) s.deleteRule(i); } catch {} }); }`);
if (V.includes("meta")) inj.push(`{ const sa = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { return sa.call(this, k, this.tagName === "META" && v === "color-scheme" ? "x-cs" : v); }; addEventListener("DOMContentLoaded", () => document.querySelectorAll('meta[name="color-scheme"]').forEach((m) => sa.call(m, "name", "x-cs"))); }`);
if (V.includes("marks")) inj.push(`{ const strip = () => document.querySelectorAll('[class*="Intro-module"][class*="mark"]').forEach((m) => m.remove()); window.__strip = strip; }`);
if (V.includes("blur")) inj.push(`addEventListener("click", () => setTimeout(() => document.activeElement?.blur?.(), 0), true);`);
if (V.includes("nowarm")) inj.push(`{ const mm = 1; }`);
if (inj.length) await d.send("Page.addScriptToEvaluateOnNewDocument", { source: inj.join("\n") });
const addCss = () => css.length && d.evaluate(`(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(css.join("\n"))}; document.head.append(s); return 1; })()`);
await d.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__fr=[];(function l(p){requestAnimationFrame((t)=>{if(p)window.__fr.push([t,t-p]);l(t)})})(0)` });
await d.navigate("http://127.0.0.1:3021/"); await sleep(1500); await addCss(); await sleep(4500);
await d.evaluate(`document.documentElement.style.scrollBehavior='auto',document.querySelector('#projects').scrollIntoView(),1`); await sleep(MOBILE ? 4000 : 8000);
const ev = []; d.on("Tracing.dataCollected", (p) => ev.push(...p.value));
const res = { open: [], back: [] };
const run = async (key, act, ms) => {
  ev.length = 0; await d.send("Tracing.start", { traceConfig: { includedCategories: ["devtools.timeline"] } });
  const t0 = await d.evaluate("performance.now()"); await act(); await sleep(ms);
  const fr = JSON.parse(await d.evaluate(`JSON.stringify(window.__fr.filter((f) => f[0] - f[1] >= ${t0} + 20).map((f) => f[1]))`));
  const done = new Promise((r) => d.on("Tracing.tracingComplete", r)); await d.send("Tracing.end"); await done;
  const sum = (n) => ev.filter((e) => e.name === n && e.dur).reduce((s, e) => s + e.dur / 1000, 0);
  const big = ev.filter((e) => e.name === "UpdateLayoutTree" && (e.args?.elementCount ?? 0) > 100).map((e) => e.args.elementCount);
  res[key].push({ style: sum("UpdateLayoutTree"), layout: sum("Layout"), worst: Math.max(...fr), big });
};
const press = async (sel) => { const c = await d.rect(sel); if (MOBILE) return d.tap(c.x, c.y); await d.move(c.x, c.y); await sleep(500); await d.click(c.x, c.y); };
for (let i = 0; i < 3; i++) {
  if (V.includes("marks")) await d.evaluate(`window.__strip(), 1`);
  if (MOBILE) await d.evaluate(`document.querySelector('a[href="/projects/nurafshon"]').scrollIntoView({block:"center"}),1`), await sleep(400);
  await run("open", () => press('a[href="/projects/nurafshon"]'), 3400); await sleep(2500);
  await run("back", () => press('a[data-nav="proj-close"]'), 4200); await sleep(3000);
}
const med = (a) => [...a].sort((x, y) => x - y)[1];
for (const k of ["open", "back"]) console.log(`${(V.join("+") || "как есть").padEnd(22)} ${k === "open" ? "открытие" : "возврат "}  худший кадр ${med(res[k].map((r) => r.worst)).toFixed(0).padStart(4)}  стили ${med(res[k].map((r) => r.style)).toFixed(0).padStart(4)}  раскладка ${med(res[k].map((r) => r.layout)).toFixed(0).padStart(4)}  крупные пересчёты ${res[k][1].big.join("/")}`);
await d.close();
