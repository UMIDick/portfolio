// Десять переходов подряд: сколько холстов WebGL создано, память страницы, узлы и слушатели. BASE, PORT, PROFILE, GPU, HEADLESS=1
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
const d = await launch(); const B = process.env.BASE;
await d.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__gl=0;window.__lost=0;{const g=HTMLCanvasElement.prototype.getContext;const seen=new WeakSet();HTMLCanvasElement.prototype.getContext=function(t,...a){const c=g.call(this,t,...a);if(c&&/webgl/.test(t)&&!seen.has(this)){seen.add(this);window.__gl++;this.addEventListener("webglcontextlost",()=>window.__lost++)}return c}}` });
await d.navigate(B + "/"); await sleep(5000);
await d.evaluate(`document.documentElement.style.scrollBehavior="auto",document.querySelector("#projects").scrollIntoView(),1`); await sleep(6000);
const mem = async (name) => {
  await d.send("HeapProfiler.collectGarbage");
  const h = await d.send("Runtime.getHeapUsage"); const c = await d.send("Memory.getDOMCounters");
  const h2 = h.result ?? h, c2 = c.result ?? c;
  console.log(name.padEnd(28), await d.evaluate(`location.pathname+"  холстов WebGL создано "+window.__gl+", потеряно "+window.__lost+", canvas на странице "+document.querySelectorAll("canvas").length`), ` память ${(h2.usedSize / 1048576).toFixed(1)} МБ, узлов ${c2.nodes}, слушателей ${c2.jsEventListeners}, документов ${c2.documents}`);
};
/** Телефон: ссылки на соседей стоят внизу страницы — если на экране такой нет, долистать до неё. */
const reach = async (sel) => { if (!process.env.MOBILE) return; const need = await d.evaluate(`(()=>{const l=[...document.querySelectorAll('${sel}')].filter(e=>!e.closest(".gpu-warm")&&e.getBoundingClientRect().width);if(!l.length||l.some(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight-30}))return false;l.at(-1).scrollIntoView({block:"center",behavior:"instant"});return true})()`); if (need) await sleep(900); };
const press = async (sel) => { await reach(sel); const r = await d.evaluate(`(()=>{for(const e of document.querySelectorAll('${sel}')){if(e.closest(".gpu-warm"))continue;const r=e.getBoundingClientRect();if(r.width&&r.bottom>0&&r.top<innerHeight)return {x:r.x+r.width/2,y:r.y+r.height/2}}return null})()`); if (!r) throw new Error("не видно " + sel); await d.move(r.x, r.y); await sleep(250); await d.click(r.x, r.y); };
await mem("главная");
const T = Number(process.env.T ?? 3600);
const way = ['a[href="/projects/nurafshon"]', 'a[data-nav="proj-next"]', 'a[data-nav="proj-next"]', 'a[data-nav="proj-close"]', 'a[href="/projects/nukus"]', "назад", 'a[href="/projects/datacentr"]', 'a[data-nav="proj-next"]', 'a[data-nav="proj-next"]', 'a[data-nav="proj-close"]'];
for (const [i, w] of way.entries()) { if (w === "назад") await d.evaluate("history.back(),1"); else await press(w); await sleep(T); if (i % 3 === 0 || i === 9) await mem(`${i + 1}: ${w.replace(/a\[|\]|"/g, "").slice(0, 22)}`); }
await d.close();
