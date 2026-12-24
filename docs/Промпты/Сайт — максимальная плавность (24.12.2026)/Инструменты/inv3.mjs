// Кто устаревает в каждом кадре перехода: node inv3.mjs (BASE)
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const d = await launch(); const B = process.env.BASE;
await d.navigate(B + "/"); await sleep(4500);
await d.evaluate(`document.documentElement.style.scrollBehavior='auto',document.querySelector('#projects').scrollIntoView(),1`); await sleep(7000);
console.log("прогрев:", await d.evaluate(`JSON.stringify([localStorage.getItem("gpu-warm"), [...document.querySelectorAll(".gpu-warm")].map((e)=>e.innerHTML.slice(0,200))])`));
const ev = []; d.on("Tracing.dataCollected", (p) => ev.push(...p.value));
const cats = ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.invalidationTracking", "blink.user_timing"];
const run = async (name, sel, ms, from, to) => {
  const c = await d.rect(sel); await d.move(c.x, c.y); await sleep(500);
  ev.length = 0; await d.send("Tracing.start", { traceConfig: { includedCategories: cats } });
  await d.evaluate(`performance.mark("go"),1`); await d.click(c.x, c.y); await sleep(ms);
  const done = new Promise((r) => d.on("Tracing.tracingComplete", r)); await d.send("Tracing.end"); await done;
  const all = ev.slice().sort((a, b) => a.ts - b.ts); const t0 = all.find((e) => e.name === "go").ts;
  console.log("\n##", name); let prev = 0; const sum = new Map(); let frames = 0, el = 0, dur = 0;
  for (const u of all.filter((e) => e.name === "UpdateLayoutTree")) {
    const at = (u.ts - t0) / 1000; const inv = all.filter((e) => e.ts > prev && e.ts <= u.ts + 1 && /StyleRecalcInvalidationTracking/.test(e.name)); prev = u.ts;
    if (at < from || at > to) continue; frames++; el += u.args.elementCount; dur += u.dur / 1000;
    for (const e of inv) { const x = e.args?.data ?? {}; const k = [x.reason, x.extraData, x.nodeName?.slice(0, 70)].filter(Boolean).join(" | "); sum.set(k, (sum.get(k) ?? 0) + 1); }
  }
  console.log(`пересчётов ${frames}, в среднем ${(el / frames).toFixed(0)} эл., ${(dur / frames).toFixed(1)} мс`);
  for (const [k, n] of [...sum].sort((x, y) => y[1] - x[1]).slice(0, 30)) console.log("  ", (n / frames).toFixed(2), k);
};
if (process.env.SECOND) {
  const go = async (sel, ms) => { const c = await d.rect(sel); await d.move(c.x, c.y); await sleep(500); await d.click(c.x, c.y); await sleep(ms); };
  await go('a[href="/projects/nurafshon"]', 7000); await go('a[data-nav="proj-close"]', 6000);
  await run("открытие другого", 'a[href="/projects/nukus"]', 2300, 1050, 1900);
} else { await run("открытие", 'a[href="/projects/nurafshon"]', 2300, 1050, 1900); }
await d.close();
