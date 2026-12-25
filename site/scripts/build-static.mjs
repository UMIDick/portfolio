/**
 * Сборка сайта для публикации: SITE_URL=https://… node scripts/build-static.mjs → out/
 * next build (output: export) + файлы проектов по адресам с версией (/h/<версия>/…, lib/asset.ts)
 * + уменьшенные копии картинок (/h/<версия>/i/<ширина>/…webp, lib/static-image.ts) + _headers.
 * Публикация: из папки out — railway up --website (Railway, бесплатный статический сайт, до 25 МБ на файл).
 */
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { assetHash, HASHED_DIRS } from "../lib/asset-hash.mjs";
import { walkHeaders } from "./walk/headers.mjs";

execSync("node scripts/pack-assets.mjs", { stdio: "inherit" });
execSync("npx next build", { stdio: "inherit", env: { ...process.env, STATIC_SITE: "1" } });

const WIDTHS = [320, 640, 1080, 1600, 2560];
const OUT = path.resolve("out");
const PUB = path.resolve("public");
const CACHE = path.resolve(".next/cache/small-q80");
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const url = (f) => "/" + path.relative(PUB, f).replaceAll("\\", "/");

// Файлы проектов — по адресам с версией. Значки остаются и на прежних местах (их берут мессенджеры),
// снятые с сайта проекты не трогаем: на них никто не ссылается
const hidden = JSON.parse(readFileSync("content/projects.json", "utf8")).filter((p) => p.hidden).map((p) => `/projects/${p.slug}/`);
const files = HASHED_DIRS.flatMap((d) => walk(path.join(PUB, d))).filter((f) => !hidden.some((h) => url(f).startsWith(h)));
const place = (f, sub = "", ext) => {
  const to = path.join(OUT, "h", assetHash(url(f)), sub, url(f).replace(/\.\w+$/, ext ?? "$&"));
  mkdirSync(path.dirname(to), { recursive: true });
  return to;
};
for (const f of files) {
  const from = path.join(OUT, url(f));
  if (url(f).startsWith("/icons/")) copyFileSync(from, place(f));
  else renameSync(from, place(f));
}

let n = 0;
const one = async (f) => {
  // Значок ужимаем из исходного PNG: WebP sharp уменьшает ещё при чтении, и линии плана выходят чуть мягче
  const png = f.replace(/\.webp$/i, ".png");
  const from = existsSync(png) ? png : f;
  // Уменьшенные копии хранятся между сборками: адрес с версией (хеш содержимого) — готовый ключ
  const keep = path.join(CACHE, assetHash(url(f)));
  mkdirSync(keep, { recursive: true });
  for (const w of WIDTHS) {
    const small = path.join(keep, `${w}.webp`);
    if (!existsSync(small)) {
      await sharp(from).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toFile(small + ".tmp");
      renameSync(small + ".tmp", small);
    }
    copyFileSync(small, place(f, `i/${w}`, ".webp"));
    n++;
  }
};
// PNG, у которых рядом лежит WebP без потерь (pack-assets), на сайте не показываются
const queue = files.filter((f) => /\.(png|jpe?g|webp)$/i.test(f) && !(/\.png$/i.test(f) && existsSync(f.replace(/\.png$/i, ".webp"))));
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));

// Год без переспроса — только там, где адрес меняется вместе с содержимым: /h/<версия>/ и файлы Next с хешем
// в имени, и прогулка (scripts/copy-walk.mjs: /c/<имя>-<версия>/, /assets/ — имена с версией). Страницы — переспрашивает
const year = "Cache-Control: public, max-age=31536000, immutable";
writeFileSync(path.join(OUT, "_headers"), ["/h/*", "/_next/static/*"].map((p) => `${p}\n  ${year}\n`).concat(walkHeaders(OUT).map(({ path: p, headers }) => `${p}\n${headers.map(([k, v]) => `  ${k}: ${v}\n`).join("")}`)).join("\n"));
// Крупные скрипты (React, three.js) браузер разбирает целиком в фоне, пока качает: без этой пометки он разбирал
// их функции по одной посреди загрузки — 130–200 мс на React и 135–150 мс на three.js, с ней 70–90 и ~22 мс.
// Понимает Chrome с 136-й версии, для остальных это просто комментарий
const HINT = "//# allFunctionsCalledOnLoad\n";
for (const f of walk(path.join(OUT, "_next/static/chunks")).filter((f) => f.endsWith(".js") && statSync(f).size > 150 * 1024)) {
  const js = readFileSync(f, "utf8");
  if (!js.startsWith(HINT)) writeFileSync(f, HINT + js);
}

// На Windows Next кладёт данные страниц во вложенные папки, а браузер просит их с точками в имени
for (const f of walk(OUT)) {
  const m = f.match(/^(.*[\\/])(__next\.[^\\/]+[\\/].+\.txt)$/);
  if (m) copyFileSync(f, m[1] + m[2].split(/[\\/]/).join("."));
}

// Каждый адрес с версией, на который ссылаются страницы, должен существовать — иначе на сайте дыра
const missing = new Set();
for (const f of walk(OUT).filter((f) => /\.(html|txt)$/.test(f) && !f.includes(`${path.sep}h${path.sep}`)))
  for (const [u] of readFileSync(f, "utf8").matchAll(/\/h\/[0-9a-f]{10}\/[^"'\\\s,)]+/g)) if (!existsSync(path.join(OUT, decodeURI(u)))) missing.add(u);
if (missing.size) throw new Error("нет файлов: " + [...missing].slice(0, 5).join(", "));
const big = walk(OUT).filter((f) => statSync(f).size > 25 * 2 ** 20);
if (big.length || !existsSync(path.join(OUT, "404.html"))) throw new Error("не пройдёт на Railway: " + big.join(", "));
console.log("картинок:", n, "файлов:", walk(OUT).length, "МБ:", Math.round(walk(OUT).reduce((s, f) => s + statSync(f).size, 0) / 2 ** 20));
