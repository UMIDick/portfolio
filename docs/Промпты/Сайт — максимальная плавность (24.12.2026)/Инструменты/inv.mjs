// Что вызывает большие пересчёты стилей при возврате: пересчёт → последние отметки «устарело» перед ним
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const d = await launch();
await d.navigate("http://127.0.0.1:3021/"); await sleep(6000);
await d.evaluate(`document.documentElement.style.scrollBehavior='auto',document.querySelector('#projects').scrollIntoView(),1`); await sleep(9000);
const ev = []; d.on("Tracing.dataCollected", (p) => ev.push(...p.value));
const cats = ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.invalidationTracking", "disabled-by-default-devtools.timeline.stack", "blink.user_timing", "blink.animations"];
const run = async (name, act, ms) => {
  ev.length = 0; await d.send("Tracing.start", { traceConfig: { includedCategories: cats } });
  await d.evaluate(`performance.mark("go"),1`); await act(); await sleep(ms);
  const done = new Promise((r) => d.on("Tracing.tracingComplete", r)); await d.send("Tracing.end"); await done;
  const all = ev.slice().sort((a, b) => a.ts - b.ts);
  const t0 = all.find((e) => e.name === "go")?.ts ?? all[0].ts;
  console.log("\n##", name);
  let prev = 0;
  for (const u of all.filter((e) => e.name === "UpdateLayoutTree")) {
    const inv = all.filter((e) => e.ts > prev && e.ts <= u.ts + 1 && /StyleRecalcInvalidationTracking|StyleInvalidatorInvalidationTracking|ScheduleStyleInvalidationTracking/.test(e.name));
    prev = u.ts;
    if ((u.args.elementCount ?? 0) < 250) continue;
    const m = new Map();
    for (const e of inv) { const x = e.args?.data ?? {}; const st = (x.stackTrace ?? []).slice(0, 3).map((f) => `${f.functionName || "?"}@${(f.url || "").split("/").pop().slice(0, 12)}:${f.lineNumber}:${f.columnNumber}`).join(" < "); const k = [e.name.replace("InvalidationTracking", ""), x.reason, x.extraData, x.changedClass, x.changedAttribute, x.changedPseudo, (x.selectors ?? []).map((q) => q.selector).slice(0, 2).join(";"), x.nodeName?.slice(0, 60), st].filter(Boolean).join(" | "); m.set(k, (m.get(k) ?? 0) + 1); }
    console.log(`пересчёт ${(u.dur / 1000).toFixed(0)} мс / ${u.args.elementCount} эл. @${((u.ts - t0) / 1000).toFixed(0)}`, (u.args.beginData?.stackTrace ?? []).slice(0, 3).map((f) => `${f.functionName}@${(f.url || "").split("/").pop().slice(0, 12)}:${f.columnNumber}`).join(" < "));
    for (const [k, n] of [...m].sort((x, y) => y[1] - x[1]).slice(0, 7)) console.log("     ", n, k.slice(0, 330));
  }
};
const go = async (sel) => { const c = await d.rect(sel); await d.move(c.x, c.y); await sleep(600); await d.click(c.x, c.y); };
await run("открытие проекта", () => go('a[href="/projects/nurafshon"]'), 2600);
await sleep(4500);
await run("возврат", () => go('a[data-nav="proj-close"]'), 4500);
await d.close();
