/**
 * Прогулка XONADON по квартире Nurafshon — своя копия для сайта-портфолио (public/, в git не кладём).
 * Берёт опубликованную сборку XONADON (только читает): без кнопки «Проект нравится», без замечаний
 * и без связи с заказом. Запуск: node scripts/copy-walk.mjs
 *
 * Плавность (25.12.2026) — здесь же, чтобы обновление копии её не потеряло:
 *  - walk/patches.mjs вставляет в движок короткие вызовы, walk/tune.js — что они делают, walk/normals.js — счёт в фоне;
 *    место правки не нашлось — скрипт останавливается и называет его;
 *  - walk/baked.json — посчитанное один раз (яркость карт света, миниатюры комнат, список первых файлов);
 *    новая модель или движок — пересчитает сам (нужен Chrome, около минуты);
 *  - «вечер» = «день» байт в байт — второй файл не кладём;
 *  - адреса с версией: /c/nurafshon-<версия>/ и имена скриптов, браузер хранит их год (_headers — build-static.mjs).
 *    Адрес прогулки сайт берёт из public/c/walk.json (lib/content.ts), руками его нигде не писать.
 * OUT_DIR=<папка> — собрать в другое место (опыты).
 */
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { LOGO_CSS, logoMarkup, readLogo, renderLogo } from "./walk/logo.mjs";
import { applyPatches } from "./walk/patches.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FROM = process.env.XONADON_DEPLOY ?? "C:/Claude/work/furniture/XONADON/deploy";
const LINK = "nurafshon-rqkxxp";
const OUT = process.env.OUT_DIR ? path.resolve(process.env.OUT_DIR) : path.join(HERE, "..", "public");
if (OUT === path.parse(OUT).root) throw new Error("OUT_DIR — папка, а не корень диска");
const BAKED = path.join(HERE, "walk", "baked.json");
const sha = (...x) => x.reduce((h, v) => h.update(v), createHash("sha1")).digest("hex");
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const C = path.join(OUT, "c");

// Прежняя копия — долой: только то, что кладёт этот же скрипт
mkdirSync(C, { recursive: true });
for (const d of readdirSync(C)) if (d.startsWith("nurafshon-") || d === "walk.json") rmSync(path.join(C, d), { recursive: true, force: true });
for (const d of ["assets", "env", "things", "person", "decors"]) {
  rmSync(path.join(OUT, d), { recursive: true, force: true });
  if (existsSync(path.join(FROM, d))) cpSync(path.join(FROM, d), path.join(OUT, d), { recursive: true });
}
mkdirSync(path.join(OUT, "icons"), { recursive: true });
for (const f of ["favicon.svg", "favicon-32.png", "apple-touch-icon.png"]) cpSync(path.join(FROM, "icons", f), path.join(OUT, "icons", f));
const TMP = path.join(C, "nurafshon-000000");
cpSync(path.join(FROM, "c", LINK), TMP, { recursive: true });

// ------------------------------------------------------------------ движок: правки
const A = path.join(OUT, "assets");
const js = Object.fromEntries(readdirSync(A).filter((f) => f.endsWith(".js")).map((f) => [f, readFileSync(path.join(A, f), "utf8")]));
for (const f of applyPatches(js)) writeFileSync(path.join(A, f), js[f]);

// ------------------------------------------------------------------ модели: «вечер» — та же картинка, что «день»
const MAX = path.join(TMP, "walk", "max");
const walk = json(path.join(MAX, "walk.json"));
let same = 0;
for (const r of walk.rooms)
  for (const k of ["file", "half"]) {
    const [d, e] = [r.day?.[k], r.eve?.[k]];
    if (!d || !e || d === e || sha(readFileSync(path.join(MAX, d))) !== sha(readFileSync(path.join(MAX, e)))) continue;
    same += statSync(path.join(MAX, e)).size;
    rmSync(path.join(MAX, e));
    r.eve[k] = d;
  }
writeFileSync(path.join(MAX, "walk.json"), JSON.stringify(walk));

// ------------------------------------------------------------------ страница
// Экран загрузки: анимация логотипа — та же, что в XONADON, пол поднимается и опускается (слово владельца, 24.12.2026 16:40),
// но одной картинкой: пять слоёв XONADON на занятом телефоне расходились (walk/logo.mjs). Краски — фирменные при любой
// теме (при тёмной теме Windows они были чужие), полоса — ровная.
const CSS = `[data-yes],.wb-yes{display:none!important}
html,body{background:#f6f1ea}
html .xo-load.xo-load{background:#f6f1ea;color:#4a413a;transition:opacity .4s ease}
html .xo-load .xo-load-word.xo-load-word{color:#4a413a}
html .xo-load .xo-load-bar.xo-load-bar{background:#e4dacb}
html .xo-load .xo-load-bar.xo-load-bar i{background:#c99d6a;transition:transform 1.1s cubic-bezier(.25,.6,.3,1)}
html .xo-load .xo-load-msg.xo-load-msg{color:#8f8373}
html.pf-wait *,html.pf-wait *::before,html.pf-wait *::after{animation-play-state:paused!important}
${LOGO_CSS}`;
const orig = readFileSync(path.join(TMP, "index.html"), "utf8");
const mark = readLogo(orig, readdirSync(A).filter((f) => f.endsWith(".css")).map((f) => readFileSync(path.join(A, f), "utf8")).join("\n"));
const picture = await renderLogo(mark);
const LOGO = `/assets/pf-logo-${sha(picture).slice(0, 8)}.webp`;
writeFileSync(path.join(OUT, LOGO), picture);
const logo = logoMarkup(mark, LOGO);
const page = orig
  .replace(mark.html, () => logo)
  .replace(/<!-- og:xonadon -->[\s\S]*?<!-- \/og:xonadon -->/, "")
  .replace('<link rel="manifest" href="/manifest.webmanifest" />', "")
  .replace("</head>", `<style>${CSS}</style></head>`);
const ENTRY = /<script type="module" crossorigin src="(\/assets\/[^"]+)"><\/script>/;
if (!ENTRY.test(page)) throw new Error("XONADON изменился: в index.html нет запуска движка");
const tune = readFileSync(path.join(HERE, "walk", "tune.js"), "utf8");
if (!tune.includes("/*CFG*/ {}")) throw new Error("walk/tune.js: нет места для настроек /*CFG*/ {}");
/** Страница прогулки: настройка — встроенным скриптом, движок запускает она (pf.boot). */
const html = (cfg) =>
  page
    .replace(/\s*<link rel="modulepreload"[^>]*>/g, "")
    .replace(ENTRY, (_, src) => `<script>${tune.replace("/*CFG*/ {}", () => JSON.stringify({ logo, ...cfg })).replaceAll("</script", "<\\/script")}</script>\n    <script>__pf.boot("${src}")</script>`);

// ------------------------------------------------------------------ посчитать один раз
const walk3d = Object.keys(js).find((f) => f.startsWith("walk3d-"));
const src = sha(readFileSync(path.join(FROM, "c", LINK, "walk", "max", "walk.json")), walk3d, readFileSync(path.join(HERE, "walk", "bake.mjs"))).slice(0, 12);
let baked = existsSync(BAKED) ? json(BAKED) : null;
if (baked?.src !== src) {
  console.log("новая модель или движок: считаю яркость карт света и миниатюры комнат (Chrome, около минуты)…");
  writeFileSync(path.join(TMP, "index.html"), html({ bake: true }));
  const port = 3971;
  const srv = spawn(process.execPath, [path.join(HERE, "perf", "serve-static.mjs"), OUT, String(port)], { stdio: "ignore" });
  try {
    const one = async (kind, env) => {
      const to = path.join(C, `bake-${kind}.json`);
      await promisify(execFile)(process.execPath, [path.join(HERE, "walk", "bake.mjs"), `http://127.0.0.1:${port}/c/nurafshon-000000/`, to], {
        env: { ...process.env, LAPTOP: "", MOBILE: "", GPU: "", NET: "", COLD: "1", PROFILE: `bake-${kind}`, ...env },
      });
      const r = json(to);
      rmSync(to);
      return r;
    };
    const [pc, phone] = await Promise.all([one("pc", { PORT: "9871" }), one("phone", { PORT: "9872", MOBILE: "1" })]);
    baked = { src, means: { ...pc.means, ...phone.means }, assets: { pc: pc.assets, phone: phone.assets }, thumbs: { pc: pc.thumbs, phone: phone.thumbs } };
    writeFileSync(BAKED, JSON.stringify(baked, null, 1) + "\n");
  } finally {
    srv.kill();
  }
}

// ------------------------------------------------------------------ имена скриптов с версией
const normalsOf = Object.keys(js).find((f) => /^walkmax-/.test(f) && /\bas flatAwareNormals\b/.test(js[f]));
if (!normalsOf) throw new Error("XONADON изменился: flatAwareNormals больше не экспортируется (walk/normals.js)");
writeFileSync(path.join(A, "pf-normals.js"), readFileSync(path.join(HERE, "walk", "normals.js"), "utf8").replace("__WALKMAX__", normalsOf));
const code = readdirSync(A).filter((f) => /\.(js|css)$/.test(f)).sort();
const ver = sha(...code.map((f) => readFileSync(path.join(A, f)))).slice(0, 6);
const versioned = (f) => f.replace(/\.(js|css)$/, `.${ver}.$1`);
const names = new RegExp(code.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
const rename = (s) => s.replace(names, versioned);
// Скрипты, без которых прогулка не начнётся, браузер разбирает целиком в фоне (как в build-static.mjs): −0,2 с до первой комнаты
const HINT = "//# allFunctionsCalledOnLoad\n";
const early = new Set(baked.assets.pc.filter((f) => f.endsWith(".js") && !f.startsWith("draco")));
for (const f of code) {
  writeFileSync(path.join(A, f), (early.has(f) ? HINT : "") + rename(readFileSync(path.join(A, f), "utf8")));
  renameSync(path.join(A, f), path.join(A, versioned(f)));
}

// ------------------------------------------------------------------ что и когда качать
const room = walk.rooms.find((r) => r.id === "xol"); // прихожая — вход в квартиру
const m = "walk/max/";
const v = `?v=${encodeURIComponent(walk.exported)}`;
const glb = (r, k) => m + (k === "phone" ? (r.glb.m ?? r.glb.pc) : r.glb.pc).file + v;
const lm = (r, k) => m + (k === "phone" ? r.day.half : r.day.file) + v;
const kinds = (f) => ({ pc: f("pc"), phone: f("phone") });
const first = kinds((k) => [glb(room, k), lm(room, k)]);
const assets = (k, re) => baked.assets[k].filter((f) => re.test(f)).map((f) => "/assets/" + versioned(f));
const at = (slug) => (u) => (u.startsWith("/") ? u : `/c/${slug}/${u}`);
const cfgOf = (slug) => ({
  ver,
  normals: `/assets/${versioned("pf-normals.js")}`,
  means: baked.means,
  thumbs: baked.thumbs,
  modules: assets("pc", /^(?!draco).*\.js$/),
  json: ["tour.json", "walk/rooms.json", "walk/source.json", "walk/max/walk.json"].map(at(slug)),
  first: kinds((k) => first[k].map(at(slug))),
  rest: kinds((k) => walk.rooms.filter((r) => r !== room).flatMap((r) => [m + r.glb.lo.file + v, lm(r, k)]).map(at(slug))),
  missing: ["walk/excursion.json", "walk/variants.json", "walk/price.json"].filter((f) => !existsSync(path.join(TMP, f))).map(at(slug)).concat("/api/pins"),
});
const id = sha(html({}), JSON.stringify(cfgOf("")), ...files(TMP).sort().filter((f) => !f.endsWith("index.html")).map((f) => readFileSync(f))).slice(0, 8);
const slug = `nurafshon-${id}`;
const cfg = cfgOf(slug);
writeFileSync(path.join(TMP, "index.html"), rename(html(cfg)));
renameSync(TMP, path.join(C, slug));

// Для сайта: адрес и файлы, которые можно тихо скачать заранее (components/WalkCover.tsx)
const warm = kinds((k) => [`/c/${slug}/`, LOGO, ...assets(k, /./), ...cfg.json, ...cfg.first[k]]);
// Прежний адрес (до 25.12.2026) — вдруг его кто-то сохранил
mkdirSync(path.join(C, "nurafshon-walk00"));
writeFileSync(path.join(C, "nurafshon-walk00", "index.html"), `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>XONADON</title><meta http-equiv="refresh" content="0;url=/c/${slug}/">`);
writeFileSync(path.join(C, "walk.json"), JSON.stringify({ nurafshon: { href: `/c/${slug}/`, warm } }, null, 1));
console.log(`готово: /c/${slug}/ · скрипты ${ver} · «вечер» без дублей −${(same / 1e6).toFixed(1)} МБ`);
