// ЗАПИСЬ ПЕРЕХОДОВ кадрами: открытие проекта, соседний, ← Портфолио, «Назад». Для сравнения двух сборок глазами.
// LAPTOP=1 CPU=1 HEADLESS=1 BASE=<адрес> DIR=<папка> node film-trans.mjs → <папка>/<шаг>/<мс от нажатия>.jpg
// потом: node film-sheet.mjs <папка «до»> <папка «после»> <куда.png> <шаг> <мс,мс,…>
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs"); const { writeFileSync, mkdirSync, rmSync } = await import("node:fs");
const d = await launch(); const dir = process.env.DIR; rmSync(dir, { recursive: true, force: true });
let frames = []; d.on("Page.screencastFrame", (p) => { frames.push([p.metadata.timestamp, p.data]); d.send("Page.screencastFrameAck", { sessionId: p.sessionId }); });
/** Телефон: ссылки на соседей стоят внизу страницы — если на экране такой нет, долистать до неё. */
const reach = async (sel) => { if (!process.env.MOBILE) return; const need = await d.evaluate(`(()=>{const l=[...document.querySelectorAll('${sel}')].filter(e=>!e.closest(".gpu-warm")&&e.getBoundingClientRect().width);if(!l.length||l.some(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight-30}))return false;l.at(-1).scrollIntoView({block:"center",behavior:"instant"});return true})()`); if (need) await sleep(900); };
const at = async (sel) => (await reach(sel), d.evaluate(`(()=>{for(const e of document.querySelectorAll('${sel}')){if(e.closest(".gpu-warm"))continue;const r=e.getBoundingClientRect();if(r.width&&r.bottom>0&&r.top<innerHeight)return {x:r.x+r.width/2,y:r.y+r.height/2}}return null})()`));
const rec = async (name, act, ms) => {
  frames = []; await d.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: 960, maxHeight: 420, everyNthFrame: 1 }); await sleep(150);
  const t0 = Date.now() / 1000; await act(); await sleep(ms); await d.send("Page.stopScreencast"); mkdirSync(`${dir}/${name}`, { recursive: true });
  const t = frames.map(([x]) => Math.round((x - t0) * 1000)); frames.forEach(([, b], i) => writeFileSync(`${dir}/${name}/${String(Math.max(0, t[i])).padStart(5, "0")}.jpg`, Buffer.from(b, "base64")));
  writeFileSync(`${dir}/${name}/t.json`, JSON.stringify(t)); console.log(name, "кадров", frames.length);
};
const click = async (sel) => { const r = await at(sel); if (!r) throw new Error("не видно " + sel); await d.move(r.x, r.y); await sleep(300); await d.click(r.x, r.y); };
await d.navigate(process.env.BASE + "/"); await sleep(5000); await d.wheel(640, 300, 120); await sleep(2500); await d.wheel(640, 300, 120); await sleep(Number(process.env.WAIT ?? 6000)); // WAIT=14000 — макеты точно ожили: до этого карточка летит светлой, после — тёмной
await rec("открытие", () => click('a[href="/projects/nurafshon"]'), 5200);
if (process.env.ONLY === "открытие") await d.close(), process.exit(0);
await rec("соседний", () => click('a[data-nav="proj-next"]'), 4800);
await rec("портфолио", () => click('a[data-nav="proj-close"]'), 4200);
await click('a[href="/projects/nukus"]'); await sleep(5500);
await rec("назад", () => d.evaluate("history.back(),1"), 4200);
await d.close();
