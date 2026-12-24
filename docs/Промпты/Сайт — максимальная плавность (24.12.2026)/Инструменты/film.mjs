// ЗАПИСЬ ЭКРАНА кадрами: ловит то, чего не видят снимки (мелькнувший прогрев, чужой макет, скачок яркости).
// LAPTOP=1 GPU=low COLD=1 HEADLESS=1 BASE=<адрес> DIR=<папка> node film.mjs   (STAY=1 — стоять на обложке; иначе обложка → резюме → проекты)
// потом: python -X utf8 jumps.py <папка> — печатает резкие скачки между кадрами (прокрутка тоже даёт небольшие, до 5)
// весь путь на экране записью кадров + отметка, когда шёл скрытый переход; скачки яркости = что-то мелькнуло
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs"); const { writeFileSync, mkdirSync, rmSync } = await import("node:fs");
const d = await launch(); const dir = process.env.DIR; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
await d.navigate(process.env.BASE + "/");
await d.evaluate(`window.__vt=[];(()=>{const o=Element.prototype.startViewTransition;if(o)Element.prototype.startViewTransition=function(f){__vt.push(['начало',Math.round(performance.now())]);const v=o.call(this,f);v.finished.then(()=>__vt.push(['конец',Math.round(performance.now())]),(e)=>__vt.push(['сбой '+e,0]));return v}})(),1`);
const frames = []; d.on("Page.screencastFrame", (p) => { frames.push([p.metadata.timestamp, p.data]); d.send("Page.screencastFrameAck", { sessionId: p.sessionId }); });
const wheel = () => d.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 300, deltaX: 0, deltaY: 120 });
await sleep(2500); await d.send("Page.startScreencast", { format: "jpeg", quality: 60, maxWidth: 480, maxHeight: 400, everyNthFrame: 1 });
if (process.env.STAY) await sleep(18000); else { await sleep(2000); await wheel(); await sleep(3500); await wheel(); await sleep(9500); }
await d.send("Page.stopScreencast"); const o = await d.evaluate(`JSON.stringify([performance.timeOrigin/1000,__vt])`); const [org, vt] = JSON.parse(o);
writeFileSync(dir + "/t.json", JSON.stringify(frames.map(([t]) => Math.round((t - org) * 1000)))); console.log("кадров", frames.length, "скрытый переход", JSON.stringify(vt)); frames.forEach(([, b], i) => writeFileSync(`${dir}/${String(i).padStart(4, "0")}.jpg`, Buffer.from(b, "base64"))); await d.close();
