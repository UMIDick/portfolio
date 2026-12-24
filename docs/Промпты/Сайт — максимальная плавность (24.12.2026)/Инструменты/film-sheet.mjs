// Лента кадров двух записей рядом: node film-sheet.mjs <до> <после> <куда.png> <шаг> <мс,мс,…>
import { createRequire } from "node:module"; import { readdirSync } from "node:fs";
const sharp = createRequire("file:///C:/Claude/portfolio/site/package.json")("sharp"); const [a, b, out, step, times] = process.argv.slice(2); const W = 400, H = 172, T = times.split(",").map(Number); const put = [];
for (const [row, dir] of [a, b].entries()) { const f = readdirSync(`${dir}/${step}`).filter((x) => x.endsWith(".jpg")).sort(); for (const [i, t] of T.entries()) { const g = f.filter((x) => parseInt(x) <= t).at(-1) ?? f[0]; put.push({ input: await sharp(`${dir}/${step}/${g}`).resize(W, H, { fit: "fill" }).toBuffer(), left: row * (W + 8), top: i * (H + 4) }); } }
await sharp({ create: { width: 2 * W + 8, height: T.length * (H + 4), channels: 3, background: "#ff00ff" } }).composite(put).png().toFile(out);
