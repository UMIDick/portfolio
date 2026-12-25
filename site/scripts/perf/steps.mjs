/**
 * Общее для сценариев плавности (smooth.mjs — ПК, mobile.mjs — телефон, walk.mjs — прогулка):
 * шаг = действие + интервалы между кадрами (rAF). Печатает и сохраняет в JSON:
 * худшие кадры, сколько кадров дольше 33 и 50 мс, когда они были (мс от начала шага).
 *
 * TRACE=1 — трассировка каждого шага и причина каждого кадра дольше WHY_MS (33) — explain.mjs;
 *   сырые трассировки удаляются (KEEP_TRACE=1 — оставить в .perf/trace-<PROFILE>-<N>.json).
 * LOAF=1 — длинные кадры главного потока с атрибуцией скриптов.
 * ONLY=<часть названия> — трассировать только эти шаги. JSON=<файл> — куда писать итог.
 */
import { rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { sleep, out, MOBILE, LAPTOP, W, H, MW, MH } from "./driver.mjs";

const TRACE = !!process.env.TRACE;
const WHY_MS = Number(process.env.WHY_MS ?? 33);

/** Загрузка процессора всего ПК за полсекунды, % — рядом работают другие чаты, замер бывает шумным. */
export async function cpuLoad() {
  const snap = () => os.cpus().reduce((a, c) => [a[0] + c.times.idle, a[1] + Object.values(c.times).reduce((x, y) => x + y, 0)], [0, 0]);
  const a = snap();
  await sleep(500);
  const b = snap();
  return Math.round(100 * (1 - (b[0] - a[0]) / (b[1] - a[1])));
}

export async function makeSteps(d, defaultFile) {
  const { evaluate } = d;
  const file = process.env.JSON ?? out(defaultFile);
  const meta = {
    profile: MOBILE ? `телефон ${MW}×${MH}` : LAPTOP ? `ноутбук ${W}×${H}` : `${W}×${H}`,
    visit: process.env.COLD ? "первый" : "повторный",
    gpu: process.env.GPU ?? "main",
    net: process.env.NET ?? "локально",
    trace: TRACE,
    load: await cpuLoad(),
    date: new Date().toISOString(),
  };
  const errors = [];
  d.on("Runtime.exceptionThrown", (p) => errors.push((p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? "").slice(0, 200)));

  // Счётчик кадров — на каждой новой странице; цикл rAF идёт только во время замера (__frOn):
  // постоянный rAF сам отнимал бы у страницы простой, и фоновая подготовка (прогрев, макеты)
  // шла бы не так, как у посетителя. gen — чтобы после остановки и запуска не шли два цикла сразу
  await d.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__fr = []; window.__frGen = 0; window.__frStart = () => { if (window.__frOn) return; window.__frOn = true; const gen = ++window.__frGen; (function loop(prev) { requestAnimationFrame((t) => { if (gen !== window.__frGen) return; if (prev) window.__fr.push([t, t - prev]); if (window.__frOn) loop(t); }); })(0); };
      if (window === top) window.__frStart();`,
  });

  const results = [];
  let start = 0;
  let start2 = null;
  let traced = false;
  let n = 0;
  const wantTrace = (name) => TRACE && (!process.env.ONLY || name.includes(process.env.ONLY));
  const save = () => writeFileSync(file, JSON.stringify({ meta, errors, steps: results }, null, 1));

  const begin = async (name) => {
    n++;
    traced = wantTrace(name);
    if (traced) await d.traceStart();
    start = await evaluate(`window.__frStart(), performance.mark("step:${n}"), performance.now()`);
    // Прогулка в своём процессе рисует свои кадры — их считаем отдельно
    if (d.isolated()) start2 = await d.inside(`window.__frStart(), performance.now()`);
  };
  const end = async (name, extra) => {
    // Кадр, начатый до шага, не считаем: в нём запуск трассировки и профиля V8, а не страница
    // Сначала забрать кадры и остановить счётчик: выгрузка трассировки сама даёт длинный кадр
    const f = JSON.parse(await evaluate(`window.__frOn = false, JSON.stringify(window.__fr.filter(([t, v]) => t - v >= ${start} - 1))`));
    const long = f.filter(([, v]) => v > WHY_MS).map(([t, v]) => ({ ms: Math.round(v), at: Math.round(t - v - start), t }));
    const worst = f.map(([, v]) => v).sort((a, b) => b - a).slice(0, 5).map(Math.round);
    const over = Math.round(f.reduce((s, [, v]) => s + Math.max(0, v - 17.5), 0));
    const r = { name, frames: f.length, worst, over33: long.length, over50: long.filter((l) => l.ms > 50).length, over, long: long.map(({ ms, at }) => ({ ms, at })), ...extra };
    if (start2 !== null) {
      const g = JSON.parse((await d.inside(`window.__frOn = false, JSON.stringify(window.__fr.filter(([t, v]) => t - v >= ${start2} - 1).map(([, v]) => v))`)) ?? "[]");
      if (g.length) r.inner = { frames: g.length, fps: Math.round((1000 * g.length) / g.reduce((a, b) => a + b, 0)), worst: [...g].sort((a, b) => b - a).slice(0, 5).map(Math.round), over33: g.filter((v) => v > WHY_MS).length, over50: g.filter((v) => v > 50).length };
      start2 = null;
    }
    results.push(r);
    console.log(`${name.padEnd(38)} кадров ${String(f.length).padStart(4)}  худшие ${worst.slice(0, 4).join(" ").padEnd(17)} >33: ${String(r.over33).padStart(2)}  ${long.length ? long.map((l) => `${l.ms}@${l.at}`).join(" ") : ""}`);
    if (r.inner) console.log(`${"    внутри прогулки".padEnd(38)} кадров ${String(r.inner.frames).padStart(4)}  худшие ${r.inner.worst.slice(0, 4).join(" ").padEnd(17)} >33: ${String(r.inner.over33).padStart(2)}  ${r.inner.fps} кадров/с`);
    if (process.env.LOAF || traced) {
      const loaf = JSON.parse(await evaluate(`JSON.stringify((window.__prof?.loaf ?? []).filter((l) => l.start >= ${start}))`)).filter((l) => l.dur > 40);
      r.loaf = loaf.map((l) => ({
        ms: Math.round(l.dur), at: Math.round(l.start - start), block: Math.round(l.block), render: Math.round(l.render), styleLayout: Math.round(l.styleLayout),
        scripts: l.scripts.sort((a, b) => b.dur - a.dur).slice(0, 3).map((s) => `${s.fn || s.name}@${s.src}:${s.line} ${Math.round(s.dur)}${s.forced ? ` (раскладка ${Math.round(s.forced)})` : ""}`),
      }));
      if (process.env.LOAF) for (const l of r.loaf) console.log(`      loaf ${l.ms}@${l.at} block ${l.block} render ${l.render} sl ${l.styleLayout} ${l.scripts.join(", ")}`);
    }
    if (traced) {
      const tf = `trace-${process.env.PROFILE ?? "0"}-${n}.json`;
      await d.traceStop(tf);
      const { explain } = await import("./explain.mjs");
      const why = explain(out(tf), `step:${n}`, start, long);
      r.long.forEach((l, i) => (l.why = why[i]));
      for (const l of r.long) console.log(`      ${l.ms}@${l.at}  ${l.why.short}`);
      if (!process.env.KEEP_TRACE) rmSync(out(tf), { force: true });
    }
    save();
  };
  /** Шаг: действие, замер кадров в первые measure мс, затем тихая пауза до ms. */
  const step = async (name, act, ms, measure = Math.min(ms, 2500)) => {
    await begin(name);
    const extra = await act();
    await sleep(measure);
    await end(name, extra && typeof extra === "object" ? extra : undefined);
    if (ms > measure) await sleep(ms - measure);
  };
  /** Загрузка страницы: кадры с самого начала документа. */
  const load = async (name, url, ms) => {
    traced = wantTrace(name);
    n++;
    if (traced) await d.traceStart();
    await d.navigate(url);
    await sleep(300);
    // Отметка нужна только для привязки трассировки ко времени страницы
    await evaluate(`performance.mark("step:${n}"), 1`);
    start = 0;
    await sleep(ms - 300);
    await end(name);
  };
  /** Центр первого элемента, целиком видимого в окне (null — такого нет). */
  const visible = (sel) =>
    evaluate(`(() => { for (const el of document.querySelectorAll(${JSON.stringify(sel)})) {
      const b = el.getBoundingClientRect(); if (b.width && b.top >= -6 && b.bottom <= innerHeight + 6 && b.left >= -6 && b.right <= innerWidth + 6) return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; } return null; })()`);
  /** Дождаться элемента, мс. */
  const waitFor = async (sel, ms = 15000) => {
    for (let t = 0; t < ms; t += 200) {
      if (await evaluate(`!!document.querySelector(${JSON.stringify(sel)})`)) return t;
      await sleep(200);
    }
    throw new Error("не дождался " + sel);
  };
  const finish = async () => {
    meta.loadEnd = await cpuLoad();
    save();
    if (errors.length) console.log("ошибки страницы:", errors.join(" | "));
    console.log(`ПК загружен на ${meta.load}–${meta.loadEnd} %; ${file}`);
    await d.close();
  };
  return { step, load, visible, waitFor, finish, results };
}
