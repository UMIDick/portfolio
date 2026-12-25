// Кто пересчитывает стили в покое на экране: who.mjs (MOBILE=1, BASE) — счётчики по секундам и идущие анимации
process.env.MOBILE ??= "1";
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const d = await launch();
await d.send("Performance.enable");
const m = async () => Object.fromEntries((await d.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
const anims = () => d.evaluate(`JSON.stringify(document.getAnimations().filter(a=>a.playState==="running").map(a=>{const e=a.effect.target;const r=e.getBoundingClientRect();return (a.animationName||a.transitionProperty||"?")+(a.effect.pseudoElement||"")+" "+(a.timeline?.constructor.name)+" "+e.tagName+"."+String(e.className.baseVal??e.className).slice(0,50)+" y"+Math.round(r.top)+(e.closest(".gpu-warm")?" [прогрев]":"")}))`);
await d.navigate(process.env.BASE + "/");
await sleep(Number(process.env.T0 ?? 9000));
await d.evaluate(`document.documentElement.style.scrollBehavior="auto",document.querySelector("#resume").scrollIntoView(),1`);
for (let i = 0; i < 10; i++) {
  const a = await m(); await sleep(1000); const b = await m();
  const w = await d.evaluate(`JSON.stringify([...document.querySelectorAll(".gpu-warm")].map(e=>e.className))`);
  console.log(i + 1, "с  стили", Math.round(b.RecalcStyleCount - a.RecalcStyleCount), "раскладка", Math.round(b.LayoutCount - a.LayoutCount), "поток", Math.round((b.TaskDuration - a.TaskDuration) * 100) + "%", w);
  if (i % 3 === 1) console.log("   ", JSON.parse(await anims()).join("\n    "));
}
await d.close();
