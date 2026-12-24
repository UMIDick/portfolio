/**
 * Прогулка XONADON по квартире Nurafshon — своя копия для сайта-портфолио (public/, в git не кладём).
 * Берёт опубликованную сборку XONADON (только читает): без кнопки «Проект нравится», без замечаний
 * и без связи с заказом. Запуск: node scripts/copy-walk.mjs  → /c/nurafshon-walk00/index.html
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FROM = process.env.XONADON_DEPLOY ?? "C:/Claude/work/furniture/XONADON/deploy";
const LINK = "nurafshon-rqkxxp";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const DIR = path.join(OUT, "c", "nurafshon-walk00");

for (const d of ["assets", "env", "things", "person", "decors"]) {
  rmSync(path.join(OUT, d), { recursive: true, force: true });
  if (existsSync(path.join(FROM, d))) cpSync(path.join(FROM, d), path.join(OUT, d), { recursive: true });
}
for (const f of ["favicon.svg", "favicon-32.png", "apple-touch-icon.png"]) cpSync(path.join(FROM, "icons", f), path.join(OUT, "icons", f));
rmSync(DIR, { recursive: true, force: true });
cpSync(path.join(FROM, "c", LINK), DIR, { recursive: true });
// Экран загрузки: анимация логотипа — родная XONADON, пол поднимается и опускается (слово владельца, 24.12.2026 16:40);
// здесь только фирменные краски при любой теме (при тёмной теме Windows они были чужие) и ровная полоса.
const CSS = `[data-yes],.wb-yes{display:none!important}
html,body{background:#f6f1ea}
html .xo-load.xo-load{background:#f6f1ea;color:#4a413a;transition:opacity .4s ease}
html .xo-load .xh-lm.xh-lm-loop{--lm-d:#4a413a;--lm-t:#8f8373;--lm-s:#c99d6a}
html .xo-load .xo-load-word.xo-load-word{color:#4a413a}
html .xo-load .xo-load-bar.xo-load-bar{background:#e4dacb}
html .xo-load .xo-load-bar.xo-load-bar i{background:#c99d6a;transition:transform 1.1s cubic-bezier(.25,.6,.3,1)}
html .xo-load .xo-load-msg.xo-load-msg{color:#8f8373}`;
const html = path.join(DIR, "index.html");
const text = readFileSync(html, "utf8")
  .replace(/<!-- og:xonadon -->[\s\S]*?<!-- \/og:xonadon -->/, "")
  .replace('<link rel="manifest" href="/manifest.webmanifest" />', "")
  .replace("</head>", `<style>${CSS}</style></head>`);
writeFileSync(html, text);
console.log("готово:", DIR);
