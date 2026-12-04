// Шаг 4: проверка главной и страниц проектов на разных окнах (собранный сайт).
// node step4-check.mjs <папка снимков>
//   BASE=http://localhost:3001 (по умолчанию), TAG=после — приставка имён файлов (для «до» — TAG=до, BASE=:3002)
//   SIZES=1920,1366,768,390 — окна; PAGES=home,datacentr,nukus,school,tower,flat — что снимать
//   HEADED=1 — окно Chrome с видеокартой (без него WebGL программный и паузы ложные)
// Пишет PNG и <TAG> замеры.json: интервалы кадров при перелистывании экранов (ScreenPager) и каскаде,
// раскладку карточек (наложения, влезает ли раздел), горизонтальную прокрутку, а на страницах проектов —
// положение ссылки «← Портфолио» и холста 3D. Снимок «… (без 3D).png» — тот же кадр со скрытым холстом:
// разница двух снимков = контур макета (считает overlap.py).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [OUT] = process.argv.slice(2);
const BASE = process.env.BASE ?? "http://localhost:3001";
const TAG = process.env.TAG ?? "после";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SIZE = {
  1920: { w: 1920, h: 1080 },
  1366: { w: 1366, h: 768 },
  768: { w: 768, h: 1024, mobile: true, dpr: 2 },
  390: { w: 390, h: 844, mobile: true, dpr: 2 },
};
const SIZES = (process.env.SIZES ?? "1920,1366,768,390").split(",");
const PAGES = (process.env.PAGES ?? "home,datacentr,nukus,school,tower,flat").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
// Общий профиль на все окна и запуски одного TAG: после первого окна кэш шейдеров тёплый,
// как у вернувшегося посетителя (первое окно первого запуска — холодный профиль)
const PROF = path.join(os.tmpdir(), `s4prof-${TAG}`);

// Chrome с прежним окном мог ещё не отпустить профиль — тогда новый не открывает порт: пробуем ещё раз
async function browser(s, attempt = 1) {
  try {
    return await browserOnce(s);
  } catch (e) {
    if (attempt >= 3) throw e;
    console.log("  Chrome не запустился, ещё раз:", e.message);
    await sleep(5000);
    return browser(s, attempt + 1);
  }
}

async function browserOnce(s) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const mode = process.env.HEADED
    ? ["--window-position=0,0", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
       "--force-device-scale-factor=1", "--disable-background-timer-throttling", "--disable-features=CalculateNativeWinOcclusion"]
    : ["--headless=new", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"];
  const ch = spawn(CHROME, [...mode, `--remote-debugging-port=${port}`, `--user-data-dir=${PROF}`,
    `--window-size=${Math.max(s.w, 800)},${Math.max(s.h, 700)}`, "--hide-scrollbars",
    "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "about:blank"], { stdio: "ignore" });
  let tgt;
  for (let i = 0; i < 100 && !tgt; i++) {
    await sleep(200);
    try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
  }
  if (!tgt) {
    ch.kill();
    throw new Error("нет окна на порту " + port);
  }
  const ws = new WebSocket(tgt.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pend = new Map();
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: s.dpr ?? 1, mobile: !!s.mobile });
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  const shot = async (file, clip) => {
    const r = await send("Page.captureScreenshot", clip ? { format: "png", clip: { ...clip, scale: 1 }, captureBeyondViewport: true } : { format: "png" });
    writeFileSync(path.join(OUT, file), Buffer.from(r.result.data, "base64"));
    console.log("  снимок", file);
  };
  const mouse = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const wheel = (x, y, dy) => send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: dy });
  // Интервалы кадров (rAF) за ms; действие act запускается сразу после старта счётчика
  const frames = async (ms, act) => {
    const p = ev(`new Promise((r) => { const out = []; let prev = 0; const t0 = performance.now();
      const loop = (t) => { if (prev) out.push([Math.round(t - prev), Math.round(prev - t0)]); prev = t; if (t - t0 < ${ms}) requestAnimationFrame(loop); else r(out); };
      requestAnimationFrame(loop); })`);
    await sleep(30);
    if (act) await act();
    const f = (await p) ?? [];
    const worst = f.map(([v]) => v).sort((a, b) => b - a).slice(0, 4);
    // long — кадры дольше 34 мс: «длительность@начало, мс от старта счётчика»
    return { n: f.length, worst, over: f.reduce((sum, [v]) => sum + Math.max(0, v - 17.5), 0),
      long: f.filter(([v]) => v > 34).map(([v, at]) => `${v}@${at}`) };
  };
  // Закрыть и дождаться выхода Chrome (до 10 с), чтобы следующее окно получило профиль
  const close = async () => {
    ws.close();
    const gone = new Promise((r) => ch.once("exit", r));
    ch.kill();
    await Promise.race([gone, sleep(10000)]);
  };
  return { send, ev, shot, mouse, wheel, frames, close };
}

// Раскладка карточек проектов и общие проверки окна
const LAYOUT = `(() => {
  const sec = document.getElementById('projects'), g = sec.querySelector('[class*="grid"]');
  const cards = [...g.children].map((a) => { const b = a.getBoundingClientRect(); return { slug: a.getAttribute('href').split('/').pop(), x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; });
  let overlap = [];
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i], b = cards[j];
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ox > 0 && oy > 0) overlap.push(a.slug + '×' + b.slug);
  }
  const head = sec.querySelector('[class*="head"]').getBoundingClientRect(), gb = g.getBoundingClientRect();
  return { card: cards[0].w, cards, overlap, fits: head.top >= -1 && gb.bottom <= innerHeight + 1,
    gridLeft: Math.round(gb.left), gridRight: Math.round(innerWidth - gb.right),
    hScroll: document.documentElement.scrollWidth > innerWidth };
})()`;

// Страница проекта: ссылка «← Портфолио», холст макета, заголовок
const PAGE = `(() => {
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
  const stage = document.querySelector('[data-model]:not(.gpu-warm *)');
  return { back: r(document.querySelector('a[data-nav="proj-close"]')), header: r(document.querySelector('header')),
    stage: r(stage), canvas: r(stage && stage.querySelector('canvas')), model: stage && stage.dataset.model,
    h1: r(document.querySelector('h1')), dpr: devicePixelRatio, scrollY: Math.round(scrollY),
    hScroll: document.documentElement.scrollWidth > innerWidth };
})()`;

const report = {};
for (const sz of SIZES) {
  const s = SIZE[sz];
  console.log(`== ${sz} (${s.w}×${s.h}${s.mobile ? ", телефон" : ""})`);
  const b = await browser(s);
  const R = (report[sz] = {});
  const cx = s.w / 2, cy = s.h / 2;
  if (PAGES.includes("home")) {
    await b.send("Page.navigate", { url: BASE + "/" });
    await sleep(4500);
    await b.shot(`${TAG} ${sz} главная 1 интро.png`);
    if (!s.mobile) {
      R.toResume = await b.frames(1600, () => b.wheel(cx, cy, 120));
      await sleep(2500);
      await b.shot(`${TAG} ${sz} главная 2 резюме.png`);
      // Перелистывание к проектам и весь каскад карточек (5,5 с)
      R.toProjects = await b.frames(7500, () => b.wheel(cx, cy, 120));
      await sleep(800);
      R.layout = await b.ev(LAYOUT);
      await b.shot(`${TAG} ${sz} главная 3 проекты.png`);
      for (const slug of ["datacentr", "nukus"]) {
        const c = R.layout.cards.find((k) => k.slug === slug);
        await b.mouse(c.x + c.w / 2, c.y + c.h / 2);
        await sleep(1200);
        await b.shot(`${TAG} ${sz} главная 3 проекты — под курсором ${slug}.png`);
      }
      await b.mouse(5, 5);
      await sleep(600);
      R.toContacts = await b.frames(1600, () => b.wheel(cx, cy, 120));
      await sleep(1500);
      await b.shot(`${TAG} ${sz} главная 4 контакты.png`);
      R.upToProjects = await b.frames(1600, () => b.wheel(cx, cy, -120));
      R.hash = await b.ev("location.hash");
    } else {
      // Телефон/планшет: постраничной прокрутки нет — разделы по очереди, снимок всего раздела
      for (const [i, sec] of [["2", "resume"], ["3", "projects"], ["4", "contacts"]]) {
        await b.ev(`document.getElementById('${sec}').scrollIntoView({behavior:'instant'})`);
        await sleep(sec === "projects" ? 7500 : 2500);
        if (sec === "projects") R.layout = await b.ev(LAYOUT);
        const r = await b.ev(`(() => { const b = document.getElementById('${sec}').getBoundingClientRect(); return { y: b.top + scrollY, h: b.height }; })()`);
        await b.shot(`${TAG} ${sz} главная ${i} ${sec}.png`, { x: 0, y: r.y, width: s.w, height: Math.min(r.h, 4000) });
        await b.ev(`document.getElementById('${sec}').scrollIntoView({behavior:'instant'})`);
      }
    }
    console.log("  главная:", JSON.stringify({ ...R, layout: R.layout && { ...R.layout, cards: undefined } }));
  }
  for (const slug of PAGES.filter((p) => p !== "home")) {
    await b.send("Page.navigate", { url: `${BASE}/projects/${slug}` });
    await sleep(11000);
    await b.mouse(2, s.h - 2);
    await sleep(800);
    const P = (R[slug] = await b.ev(PAGE));
    // Остановить автовращение на время пары снимков нельзя (замкнуто в компоненте) — снимки подряд
    await b.shot(`${TAG} ${sz} ${slug} 1 первый экран.png`);
    await b.ev(`document.querySelectorAll('[data-model] canvas').forEach((c) => (c.style.visibility = 'hidden')); new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    await b.shot(`${TAG} ${sz} ${slug} 1 первый экран (без 3D).png`);
    await b.ev(`document.querySelectorAll('[data-model] canvas').forEach((c) => (c.style.visibility = ''))`);
    // SPIN=N — ещё N снимков через SPIN_MS (по умолчанию 8 с): макет вращается (~70 с на оборот),
    // крыша не должна заходить на ссылку ни при каком повороте (фон страницы неподвижен — «без 3D» общий)
    for (let k = 1; k <= Number(process.env.SPIN ?? 0); k++) {
      await sleep(Number(process.env.SPIN_MS ?? 8000));
      await b.shot(`${TAG} ${sz} ${slug} 1 первый экран — поворот ${k}.png`);
    }
    if (!s.mobile) P.toOverview = await b.frames(1600, () => b.wheel(cx, cy, 120));
    else await b.ev(`document.getElementById('overview').scrollIntoView({behavior:'instant'})`);
    await sleep(2500);
    await b.shot(`${TAG} ${sz} ${slug} 2 обложка и соседи.png`);
    console.log(`  ${slug}:`, JSON.stringify(P));
  }
  await b.close();
  await sleep(1500);
  // После каждого окна — на случай сбоя на следующем
  writeFileSync(path.join(OUT, `${TAG} замеры ${SIZES.join("-")} ${PAGES.length === 6 ? "все" : PAGES.join("-")}.json`), JSON.stringify(report, null, 1));
}
process.exit(0);
