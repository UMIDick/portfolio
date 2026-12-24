/**
 * Сборка сайта для публикации: SITE_URL=https://… node scripts/build-static.mjs → out/
 * next build (output: export) + уменьшенные копии картинок (/i/<ширина>/…webp, см. lib/static-image.ts).
 * Публикация: из папки out — railway up --website (Railway, бесплатный статический сайт, до 25 МБ на файл).
 */
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

execSync("npx next build", { stdio: "inherit", env: { ...process.env, STATIC_SITE: "1" } });

const WIDTHS = [320, 640, 1080, 1600, 2560];
const OUT = path.resolve("out");
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = ["icons", "projects"].flatMap((d) => walk(path.resolve("public", d))).filter((f) => /\.(png|jpe?g)$/i.test(f));
let n = 0;
const one = async (f) => {
  const rel = path.relative(path.resolve("public"), f).replace(/\.\w+$/, ".webp");
  for (const w of WIDTHS) {
    const to = path.join(OUT, "i", String(w), rel);
    mkdirSync(path.dirname(to), { recursive: true });
    await sharp(f).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toFile(to);
    n++;
  }
};
const queue = [...files];
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));
writeFileSync(path.join(OUT, "_headers"), "/i/*\n  Cache-Control: public, max-age=0, must-revalidate\n\n/projects/*\n  Cache-Control: public, max-age=0, must-revalidate\n");
// На Windows Next кладёт данные страниц во вложенные папки, а браузер просит их с точками в имени
for (const f of walk(OUT)) {
  const m = f.match(/^(.*[\\/])(__next\.[^\\/]+[\\/].+\.txt)$/);
  if (m) copyFileSync(f, m[1] + m[2].split(/[\\/]/).join("."));
}
const big = walk(OUT).filter((f) => statSync(f).size > 25 * 2 ** 20);
if (big.length || !existsSync(path.join(OUT, "404.html"))) throw new Error("не пройдёт на Railway: " + big.join(", "));
console.log("картинок:", n, "файлов:", walk(OUT).length, "МБ:", Math.round(walk(OUT).reduce((s, f) => s + statSync(f).size, 0) / 2 ** 20));
