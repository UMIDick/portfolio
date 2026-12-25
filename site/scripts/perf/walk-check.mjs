/**
 * Прогулка на странице Nurafshon — поведение (не скорость): да/нет по каждому пункту.
 * BASE=… LAPTOP=1|MOBILE=1 HEADLESS=1 node scripts/perf/walk-check.mjs
 * Живой сайт — с WAIT=60000 (сколько ждать каждого пункта, мс): сеть медленнее. NET=far — как он виден из Ташкента.
 */
import { createHash } from "node:crypto";
import { launch, sleep, MOBILE } from "./driver.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3029";
const d = await launch({ cpu: 1 });
let bad = 0;
const say = (ok, name, more = "") => (ok || bad++, console.log(`${ok ? "да " : "НЕТ"}  ${name}${more !== "" ? " — " + more : ""}`));
const errors = [];
d.on("Runtime.exceptionThrown", (p) => errors.push((p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 200)));
const reqs = [];
await d.send("Network.enable");
d.on("Network.requestWillBeSent", (p) => reqs.push(p.request.url));
const until = async (f, ms = Number(process.env.WAIT ?? 25000)) => { const t = Date.now(); while (Date.now() - t < ms) { const r = await f(); if (r) return Date.now() - t || 1; await sleep(60); } return 0; };
const shot = async () => createHash("sha1").update((await d.send("Page.captureScreenshot", { format: "png" })).data).digest("hex");
const cover = 'button[class*="WalkCover"]';
const visible = `(() => { const l = [...document.querySelectorAll(".xo-load")].filter((e) => { const s = getComputedStyle(e); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0.05; }); return document.querySelector("canvas") && !l.length ? 1 : 0; })()`;
const press = async (sel) => { const r = await d.rect(sel); await (MOBILE ? d.tap(r.x, r.y) : d.click(r.x, r.y)); };
const frames = () => d.evaluate('document.querySelectorAll("iframe").length');
const toCover = () => d.evaluate(`document.documentElement.style.scrollBehavior = "auto", document.querySelector('${cover}').scrollIntoView({ block: "center" }), 1`);
const closeSel = 'dialog[open] button[class*="WalkCover"][class*="close"]';

await d.navigate(BASE + "/projects/nurafshon");
await sleep(3500);
say((await frames()) === 0 && !reqs.some((u) => u.includes("/walk/")), "на первом экране прогулка не качается");
console.log("     сеть глазами браузера:", await d.evaluate('navigator.connection.effectiveType + ", задержка " + navigator.connection.rtt + " мс"'));
await toCover();
if (!MOBILE) await d.move(5, 5);
if (MOBILE) {
  const t = await until(() => reqs.some((u) => u.includes("xol-day-half")));
  await sleep(2500);
  say(t && (await frames()) === 0, "телефон: заранее только файлы", `${reqs.filter((u) => u.includes("/walk/max/")).map((u) => u.split("/").pop().split("?")[0]).join(", ")}`);
} else {
  await until(async () => (await frames()) === 1);
  say((await frames()) === 1, "прогулка готовится невидимо");
  // Чертёж открыт — прогулка ждёт
  const t = await until(() => d.inside("window.__pf?.ready ? 1 : 0"));
  say(t, "первая комната готова до входа", t + " мс");
  await sleep(1500);
  const a = await shot();
  await d.evaluate('document.querySelector("iframe").style.display = "none", 1');
  await sleep(200);
  say(a === (await shot()), "её не видно: снимок страницы с ней и без неё одинаков");
  await d.evaluate('document.querySelector("iframe").style.display = "", 1');
  await sleep(300);
  say(await d.evaluate(`document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest("dialog") ? 0 : 1`), "нажатия идут странице, а не ей");
  say(!(await d.inside('performance.getEntriesByType("resource").some((e) => /spalni\\.glb|detskiy\\.glb|sanuzel\\.glb/.test(e.name))')), "полные файлы других комнат до входа не качаются");
}
await press(cover);
const open = await until(() => d.inside(visible));
say(open, "вход", open + " мс");
say(await d.evaluate('document.documentElement.dataset.sheetViewer !== undefined && document.activeElement?.tagName === "IFRAME" ? 1 : 0'), "макет страницы замер, клавиши идут в прогулку");
if (!MOBILE) {
  const all = await until(() => d.inside('window.__su.interior.w3health().rooms.every((r) => r.shown === "full") ? 1 : 0'));
  say(all, "остальные комнаты догрузились", all + " мс");
}
// Потеря видеоконтекста (так бывает после сна ноутбука)
await sleep(800);
const pix = `(() => { const w = window.__pf.w, gl = w.renderer.getContext(), px = new Uint8Array(4 * 64); w.draw(); let s = 0; for (let i = 1; i < 9; i++) { gl.readPixels((gl.drawingBufferWidth * i / 9) | 0, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); s += px[0] + px[1] + px[2]; } return s; })()`;
const p0 = await d.inside(pix);
await d.inside('window.__lose = window.__pf.w.renderer.getContext().getExtension("WEBGL_lose_context"), __lose.loseContext(), 1');
await sleep(700);
await d.inside("__lose.restoreContext(), 1");
await sleep(3500);
const p1 = await d.inside(pix);
say(p0 && p1 && Math.abs(p0 - p1) < p0 * 0.02, "после потери видеоконтекста картинка та же", `${p0} / ${p1}`);
await press(closeSel);
await sleep(700);
say((await frames()) === 0 && (await d.evaluate(`document.documentElement.dataset.sheetViewer === undefined && ![...document.querySelectorAll('[style*="content-visibility"]')].some((e) => e.style.contentVisibility === 'hidden') ? 1 : 0`)), "выход: прогулка выгружена, страница открыта");
say(await d.evaluate(`document.activeElement === document.querySelector('${cover}') ? 1 : 0`), "фокус вернулся на кнопку");
// Быстро: войти и сразу выйти, трижды
for (let i = 0; i < 3; i++) await press(cover), await sleep(250), await press(closeSel), await sleep(250);
await sleep(500);
say((await frames()) === 0, "быстрые «войти — выйти»");
if (!MOBILE) {
  // Чертёж открыт во время подготовки
  await d.navigate(BASE + "/projects/nurafshon");
  await sleep(3000);
  await toCover();
  await until(async () => (await frames()) === 1);
  await d.evaluate('document.documentElement.dataset.sheetViewer = "", 1');
  await sleep(2500);
  const n0 = await d.inside('performance.getEntriesByType("resource").length');
  await sleep(1500);
  const n1 = await d.inside('performance.getEntriesByType("resource").length');
  const r = await d.inside("window.__pf?.ready ? 1 : 0");
  await d.evaluate("delete document.documentElement.dataset.sheetViewer, 1");
  const t2 = await until(() => d.inside("window.__pf?.ready ? 1 : 0"));
  say(!r && n0 === n1 && t2, "открыт чертёж — подготовка ждёт и потом продолжается", `${n0} = ${n1}, потом ${t2} мс`);
  await d.evaluate("scrollTo(0, 0), 1");
  await sleep(21500);
  say((await frames()) === 0, "ушёл от кнопки на 20 с — память отдана");
}
say(!errors.length, "без ошибок в журнале", errors.join(" | "));
console.log(bad ? `не прошло: ${bad}` : "всё прошло");
await d.close();
