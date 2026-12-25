/**
 * Проверка целости сайта (не скорость): все ссылки и файлы страниц отвечают, консоль без ошибок, ничего
 * не шире окна, контакты верные, каждый чертёж и рендер открывается в полном размере, 3D оживает.
 *   BASE=https://… LAPTOP=1|MOBILE=1|VW=1920 VH=960 HEADLESS=1 node scripts/perf/site-check.mjs
 * ALL=1 — пролистать все чертежи и рендеры (≈1,5 мин на проект; ONLY=<slug> — один проект), иначе по два первых.
 * Сервер: serve-static.mjs или живой сайт.
 */
import { readFileSync } from "node:fs";
import { launch, sleep, MOBILE, W, H, MW, MH } from "./driver.mjs";

const BASE = (process.env.BASE ?? "http://localhost:3000").replace(/\/$/, "");
const read = (f) => JSON.parse(readFileSync(new URL(`../../content/${f}`, import.meta.url), "utf8"));
const site = read("site.json");
const slugs = site.projectsIntro.order.filter((s) => !process.env.ONLY || s === process.env.ONLY);
let bad = 0;
const say = (ok, name, more = "") => (ok || bad++, console.log(`${ok ? "да " : "НЕТ"}  ${name}${more !== "" ? " — " + more : ""}`));

// ── Файлы: всё, на что ссылаются страницы ──
const pages = ["/", ...site.projectsIntro.order.map((s) => "/projects/" + s)];
const urls = new Set(["/_headers-нет-такой-страницы"]);
const outer = new Set();
for (const p of pages) {
  const r = await fetch(BASE + p);
  const html = await r.text();
  say(r.ok, "страница " + p, r.status);
  for (const [, u] of html.matchAll(/(?:href|src)="([^"]+)"/g)) (/^(https?:|mailto:)/.test(u) ? outer : urls).add(u.replaceAll("&amp;", "&"));
  for (const [u] of html.matchAll(/\/(?:h\/[0-9a-f]{10}|c|_next\/static)\/[^"'\\\s,)<]+/g)) urls.add(u);
}
urls.delete("/_headers-нет-такой-страницы");
const list = [...urls].filter((u) => u.startsWith("/"));
const broken = [];
await Promise.all(Array.from({ length: 12 }, async () => {
  while (list.length) {
    const u = list.pop();
    const r = await fetch(BASE + u, { method: "HEAD" }).catch((e) => ({ status: String(e) }));
    if (r.status !== 200) broken.push(`${r.status} ${u}`);
  }
}));
say(!broken.length, `файлы страниц отвечают (${urls.size})`, broken.slice(0, 5).join("; "));
say(outer.has(site.contacts.telegram.url), "контакт: Telegram", site.contacts.telegram.url);
say(outer.has("mailto:" + site.contacts.email), "контакт: почта", site.contacts.email);
const lost = await fetch(BASE + "/net-takoy-stranicy");
say(lost.status === 404, "несуществующий адрес — страница 404", lost.status);

// ── Браузер ──
const d = await launch({ cpu: 1 });
const errors = [];
await d.send("Network.enable");
await d.send("Log.enable");
d.on("Runtime.exceptionThrown", (p) => errors.push("исключение: " + (p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 200)));
d.on("Runtime.consoleAPICalled", (p) => ["error", "warning"].includes(p.type) && errors.push(p.type + ": " + p.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200)));
d.on("Log.entryAdded", ({ entry }) => ["error", "warning"].includes(entry.level) && errors.push(`${entry.level}: ${entry.text} ${entry.url ?? ""}`.slice(0, 200)));
d.on("Network.responseReceived", ({ response: r }) => r.status >= 400 && errors.push(`HTTP ${r.status} ${r.url}`));
const clean = (name) => (say(!errors.length, name + ": консоль чистая", errors.slice(0, 4).join(" | ")), (errors.length = 0));
const vh = MOBILE ? MH : H;
const press = (r) => (MOBILE ? d.tap(r.x, r.y) : d.click(r.x, r.y));
const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) { const r = await f(); if (r) return r; } return null; };
const wide = () => d.evaluate(`Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)`);
/** Пройти страницу сверху вниз, как посетитель: всё, что грузится по прокрутке, должно загрузиться. */
const scroll = async () => {
  await d.evaluate(`document.documentElement.style.scrollBehavior = "auto", 1`);
  for (let y = 0; y < (await d.evaluate("document.documentElement.scrollHeight")); y += vh * 0.9) await d.evaluate(`window.scrollTo(0, ${y}), 1`), await sleep(450);
};
const imgs = `[...document.images].filter((m) => !m.closest(".gpu-warm") && m.getBoundingClientRect().width && m.complete && !m.naturalWidth).map((m) => m.currentSrc)`;

await d.navigate(BASE + "/");
await sleep(4500);
await scroll();
await sleep(5000);
say(!(await wide()), "главная: не шире окна", `${MOBILE ? MW : W}×${vh}`);
say(!(await d.evaluate(imgs)).length, "главная: все картинки на месте");
clean("главная");

for (const slug of slugs) {
  await d.navigate(BASE + "/projects/" + slug);
  await until(() => d.evaluate(`location.pathname.endsWith("${slug}") && document.readyState !== "loading"`).catch(() => 0));
  await d.evaluate(`document.documentElement.style.scrollBehavior = "auto", 1`);
  const model = await until(() => d.evaluate(`document.querySelector("[data-model]")?.dataset.model === "on"`), 25000);
  say(model, slug + ": 3D-макет ожил");
  for (const [what, item, need] of [["чертежи", "[data-sheets-panel] li button", read(`sheets/${slug}.json`).length], ...(slug === "nurafshon" ? [["рендеры", 'ul[class*="RenderStrip"] li button', read("renders/nurafshon.json").length]] : [])]) {
    const n = await until(() => d.evaluate(`(() => { const n = document.querySelectorAll('${item}').length; return n === ${need} ? n : 0; })()`), 12000);
    say(n, `${slug}: ${what} — ${need}`, n ? "" : await d.evaluate(`document.querySelectorAll('${item}').length`));
    if (!n) continue;
    // instant: плавная прокрутка сайта к этому времени не кончилась бы, и нажатие попало бы мимо
    await d.evaluate(`document.querySelector('${item}').scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }), 1`);
    await sleep(1200);
    await press(await d.rect(item));
    const upTo = process.env.ALL ? need : 2;
    const small = [];
    let last = "";
    for (let i = 1; i <= upTo; i++) {
      // Полный файл: у миниатюр ширина меньше 2000 точек или адрес /i/<ширина>/
      const got = await until(() => d.evaluate(`(() => { const g = document.querySelector("dialog[open]"); const m = g?.querySelector("img"); const c = g?.querySelector('[aria-live]')?.textContent.replace(/\\s/g, "");
        return m && c === "${i}/${need}" && m.complete && m.naturalWidth && !/\\/i\\/\\d+\\//.test(m.currentSrc) ? m.naturalWidth + " " + m.currentSrc : null; })()`));
      if (!got) small.push(i); else last = got;
      if (!got && process.env.DEBUG) console.log(await d.evaluate(`JSON.stringify({ y: scrollY, sel: (() => { const r = document.querySelector('${item}').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [r.x, r.y, r.width, r.height, e?.tagName, String(e?.className)]; })(), dlg: [...document.querySelectorAll("dialog[open]")].map((g) => g.className + [...g.querySelectorAll("img")].map((m) => m.currentSrc + m.naturalWidth) + g.querySelector("[aria-live]")?.textContent) })`));
      if (i < upTo) await d.key("ArrowRight", "ArrowRight", 39);
    }
    say(!small.length, `${slug}: ${what} открываются в полном размере (${upTo})`, small.length ? "нет: " + small.join(", ") : last.split(" ")[0] + " точек");
    await d.key("Escape", "Escape", 27);
    say(await until(() => d.evaluate(`!document.querySelector("dialog[open]")`), 4000), `${slug}: ${what} — закрылось`);
    await sleep(1200); // экраны под окном открываются по одному (lib/vt-lock.ts) — прокрутка скриптом до этого не доходит
  }
  await scroll();
  await sleep(1500);
  say(!(await wide()), slug + ": не шире окна");
  say(!(await d.evaluate(imgs)).length, slug + ": все картинки на месте");
  clean(slug);
}
await d.close();
console.log(bad ? `НЕ ПРОШЛО: ${bad}` : "всё прошло");
process.exit(bad ? 1 : 0);
