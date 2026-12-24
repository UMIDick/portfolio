// весь путь одной трассировкой, без пауз между шагами: обложка → резюме → проекты → смотрим на макеты
const { launch, sleep, out } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const d = await launch(); await d.traceStart(); await d.navigate(process.env.BASE + "/"); await sleep(4500);
const wheel = async () => { await d.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 300, deltaX: 0, deltaY: 120 }); };
await d.evaluate(`performance.mark("wheel1"),1`); await wheel(); await sleep(3500); await d.evaluate(`performance.mark("wheel2"),1`); await wheel(); await sleep(Number(process.env.MS ?? 9000));
await d.traceStop(`whole-${process.env.PROFILE}.json`); await d.close();
