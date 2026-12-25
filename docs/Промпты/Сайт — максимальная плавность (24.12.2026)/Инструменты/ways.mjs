// Навигация: «Назад/Вперёд», прямой вход, нетерпеливые клики. После каждого шага страница обязана быть целой:
// нет закрытых экранов и отметок перехода, все листы на месте, холст один, прокрутка на своём экране.
// PART=ways|fast|quiet (quiet — «меньше движения»: здание на странице не меняется, пункт 16). BASE, PORT, PROFILE, HEADLESS=1
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs");
import { createHash } from "node:crypto"; import { writeFileSync } from "node:fs";
const d = await launch(); const B = process.env.BASE; const PART = process.env.PART ?? "ways"; let bad = 0;
const N = { nurafshon: 38, datacentr: 24, nukus: 30 };
const state = () => d.evaluate(`(()=>{const q=(s)=>[...document.querySelectorAll(s)].filter(e=>!e.closest(".gpu-warm"));
 return {path:location.pathname+location.hash, lock:document.documentElement.getAttributeNames().filter(a=>/vt-|sheet-viewer/.test(a)).join(), hidden:q("[data-screen],[data-vt-part],li").filter(e=>getComputedStyle(e).contentVisibility==="hidden").length, tall:q("[data-screen],li").filter(e=>e.style.height).length,
 sheets:q("[data-sheets-panel] li").length, renders:q('ul[class*="RenderStrip"] li').length, screen:+(scrollY/innerHeight).toFixed(2), model:document.querySelector("[data-model]")?.dataset.model??"", canvas:q("canvas").length, min:document.body.style.minHeight, dlg:q("dialog[open]").length, tiles:q('[data-vt-part="intro"]').filter(e=>+getComputedStyle(e).opacity<.99).length}})()`);
const check = async (name, path, screen = null) => {
  const s = await state(); const slug = path.split("/")[2]; const e = [];
  if (s.path.split("#")[0] !== path) e.push("адрес"); if (s.lock) e.push("отметка " + s.lock); if (s.hidden) e.push("закрыто " + s.hidden); if (s.tall) e.push("высота " + s.tall);
  if (slug && s.sheets !== N[slug]) e.push("листов " + s.sheets); if (slug === "nurafshon" && s.renders !== 40) e.push("рендеров " + s.renders); if (s.canvas > 1) e.push("холстов " + s.canvas); if (s.min) e.push("min-height"); if (s.dlg) e.push("окно открыто");
  if (slug && s.model !== "on") e.push("макет: " + s.model); if (screen !== null && Math.abs(s.screen - screen) > 0.02) e.push("экран " + s.screen); if (s.tiles) e.push("плиток не на месте " + s.tiles);
  if (e.length) bad++; console.log(e.length ? "ОШИБКА " : "ок     ", name.padEnd(44), s.path, "экран", s.screen, e.join("; "));
};
/** Телефон: ссылки на соседей стоят внизу страницы — если на экране такой нет, долистать до неё. */
const reach = async (sel) => { if (!process.env.MOBILE) return; const need = await d.evaluate(`(()=>{const l=[...document.querySelectorAll('${sel}')].filter(e=>!e.closest(".gpu-warm")&&e.getBoundingClientRect().width);if(!l.length||l.some(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight-30}))return false;l.at(-1).scrollIntoView({block:"center",behavior:"instant"});return true})()`); if (need) await sleep(900); };
const at = (sel) => d.evaluate(`(()=>{for(const e of document.querySelectorAll('${sel}')){if(e.closest(".gpu-warm"))continue;const r=e.getBoundingClientRect();if(r.width&&r.bottom>0&&r.top<innerHeight)return {x:r.x+r.width/2,y:r.y+r.height/2}}return null})()`);
const press = async (sel, must = true) => { await reach(sel); const r = await at(sel); if (!r) { if (must) throw new Error("не видно " + sel); return false; } await d.click(r.x, r.y); return true; };
const go = async (n) => { const h = await d.send("Page.getNavigationHistory"); await d.evaluate(n < 0 ? "history.back(),1" : "history.forward(),1"); };
const toProjects = async () => { await d.navigate(B + "/"); await sleep(4200); await d.wheel(400, 300, 120); await sleep(1500); await d.wheel(400, 300, 120); await sleep(2600); };
if (PART === "ways") {
  await d.navigate(B + "/projects/nukus"); await sleep(4500); await check("прямой вход", "/projects/nukus", 0);
  await press('a[data-nav="proj-next"]'); await sleep(5000); const p1 = await d.evaluate("location.pathname"); await check("соседний", p1, 0);
  await go(-1); await sleep(4500); await check("«Назад» к проекту", "/projects/nukus", 0);
  await go(1); await sleep(4500); await check("«Вперёд»", p1, 0);
  await press('a[data-nav="proj-close"]'); await sleep(5500); await check("← Портфолио после прямого входа", "/", 2);
  await go(-1); await sleep(4500); await check("«Назад» с главной", p1);
  await go(1); await sleep(4500); await check("«Вперёд» на главную", "/", 2);
  await d.wheel(400, 300, -120); await sleep(1500); await d.wheel(400, 300, -120); await sleep(1500); await check("вверх до обложки", "/", 0);
} else if (PART === "fast") {
  await toProjects(); await press('a[href="/projects/nurafshon"]'); await sleep(1500);
  await press('a[data-nav="proj-next"]', false); await sleep(1300); await press('a[data-nav="proj-next"]', false); await sleep(900); await press('a[data-nav="proj-prev"]', false);
  await sleep(6500); await check("три клика по соседям подряд", await d.evaluate("location.pathname"), 0);
  await press('a[data-nav="proj-close"]'); await sleep(1700); await d.wheel(400, 300, -120); await sleep(4500); await check("вернулись и сразу листаем вверх", "/", 1);
  await d.wheel(400, 300, 120); await sleep(1300); await press('a[href="/projects/datacentr"]'); await sleep(1800); await d.wheel(640, 420, 120); await sleep(120); await d.wheel(640, 420, 120); await sleep(5000); await check("открыли и сразу крутим ленту", "/projects/datacentr", 0);
  await go(-1); await sleep(700); await go(1); await sleep(6500); await check("«Назад» и сразу «Вперёд»", "/projects/datacentr");
  await d.evaluate("scrollTo(0,0),1"); await sleep(1500); await press("[data-sheets-panel] li button"); await sleep(900); await check("лист открыт (окно и закрытые — так и надо)", "/projects/datacentr").then(() => bad--); await d.key("Escape", "Escape", 27); await sleep(1600); await check("лист закрыт", "/projects/datacentr", 0);
  await go(-1); await sleep(5500); await check("«Назад»", "/", 2);
} else {
  await d.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  for (const slug of Object.keys(N)) {
    await d.navigate(`${B}/projects/${slug}`); let was = ""; const log = []; const t0 = Date.now(); let last;
    let r; while (!(r = await d.rect("[data-model], [class*=coverStage]"))?.h) await sleep(100);
    while (Date.now() - t0 < 14000) {
      const { data } = await d.send("Page.captureScreenshot", { format: "png", clip: { x: r.x - r.w / 2, y: r.y - r.h / 2, width: r.w, height: r.h, scale: 1 } });
      const h = createHash("sha1").update(data).digest("hex").slice(0, 6); if (h !== was) log.push(`${((Date.now() - t0) / 1000).toFixed(1)} с ${h}`); was = h; last = data; await sleep(200);
    }
    if (process.env.OUT) writeFileSync(`${process.env.OUT}/здание-${slug}.png`, Buffer.from(last, "base64"));
    const late = log.filter((x) => parseFloat(x) > 7).length; if (late) bad++; console.log(late ? "МЕНЯЕТСЯ" : "ок     ", slug, "картинки макета:", log.join(" → "));
  }
}
console.log(bad ? "ошибок: " + bad : "всё в порядке"); await d.close();
