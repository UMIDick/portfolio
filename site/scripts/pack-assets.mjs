/**
 * Лёгкие копии тяжёлых файлов сайта, без потерь: `npm run pack` — после новых макетов и значков.
 *  - plate.png макетов и значки из projects.json → .webp без потерь (точки те же, проверяется;
 *    exact — цвет прозрачных точек тоже сохранён, иначе по краю текстуры выходит кайма);
 *  - model.glb → model.glbz (gzip): Railway модели не сжимает, а сжимаются они вдвое и больше.
 *    Распаковывает браузер (DecompressionStream в components/modelScene.ts), старый берёт model.glb.
 * Исходные PNG и GLB остаются: из них работают скрипты макетов. Готовое не переделывается.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import sharp from "sharp";

const PUB = path.resolve("public");
const projects = JSON.parse(readFileSync("content/projects.json", "utf8"));
const kb = (n) => Math.round(n / 1024) + " КБ";
const pixels = (f) => sharp(f).ensureAlpha().raw().toBuffer();

const pngs = readdirSync(path.join(PUB, "projects")).map((s) => path.join(PUB, "projects", s, "plate.png"));
for (const p of projects) for (const f of [p.icon.dark, p.icon.light]) pngs.push(path.join(PUB, f.replace(/\.webp$/, ".png")));
for (const png of pngs.filter(existsSync)) {
  const webp = png.replace(/\.png$/, ".webp");
  const src = await pixels(png);
  if (existsSync(webp) && src.equals(await pixels(webp))) continue;
  const out = await sharp(png).webp({ lossless: true, exact: true, effort: 6 }).toBuffer();
  if (!src.equals(await pixels(out))) throw new Error("точки не совпали: " + png);
  writeFileSync(webp, out);
  console.log(path.relative(PUB, webp), kb(readFileSync(png).length), "→", kb(out.length));
}

for (const s of readdirSync(path.join(PUB, "projects"))) {
  const glb = path.join(PUB, "projects", s, "model.glb");
  if (!existsSync(glb)) continue;
  const raw = readFileSync(glb);
  const to = glb + "z";
  if (existsSync(to) && gunzipSync(readFileSync(to)).equals(raw)) continue;
  const out = gzipSync(raw, { level: 9 });
  writeFileSync(to, out);
  console.log(path.relative(PUB, to), kb(raw.length), "→", kb(out.length));
}
