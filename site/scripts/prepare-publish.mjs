/**
 * Готовит рабочую копию ветки publish к коммиту: копия становится точь-в-точь как сборка, без снятых с сайта
 * проектов (поле hidden) и их значков. Старых файлов, которых нет в сборке, не остаётся — иначе выпуск растёт впустую.
 *   node scripts/prepare-publish.mjs <папка сборки (out)> <рабочая копия ветки publish>
 * Ничего не отправляет: коммит, push и выпуск на Railway — отдельно (см. README, «Публикация»).
 */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const [from, to] = process.argv.slice(2).map((p) => path.resolve(p));
const need = ["index.html", "404.html", "_headers", "c/walk.json", "assets", "h", "_next"];
if (!from || !to || !existsSync(path.join(to, ".git"))) throw new Error("node scripts/prepare-publish.mjs <сборка> <рабочая копия с .git>");
for (const n of need) if (!existsSync(path.join(from, n))) throw new Error("в сборке нет " + n);
if (/localhost/.test(readFileSync(path.join(from, "index.html"), "utf8"))) throw new Error("сборка с адресом localhost: нужен SITE_URL");

const hidden = JSON.parse(readFileSync(new URL("../content/projects.json", import.meta.url), "utf8")).filter((p) => p.hidden).map((p) => p.slug);
const off = new RegExp(`(^|/)(projects/(${hidden.join("|")})(/|$)|icons/(${hidden.join("|")})-)`);
const rel = (root, f) => path.relative(root, f).replaceAll("\\", "/");
const list = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(path.join(d, e.name)) : [path.join(d, e.name)]));

for (const n of readdirSync(to)) if (n !== ".git") rmSync(path.join(to, n), { recursive: true, force: true });
cpSync(from, to, { recursive: true, filter: (src) => !hidden.length || !off.test(rel(from, src)) });

// Снятые проекты не должны упоминаться на страницах: файлов больше нет
const files = list(to).filter((f) => !rel(to, f).startsWith(".git/"));
for (const f of files.filter((f) => /\.(html|txt|js)$/.test(f) && !/^(c|assets)\//.test(rel(to, f)))) {
  const m = hidden.length && readFileSync(f, "utf8").match(new RegExp(`/(projects|icons)/(${hidden.join("|")})[/-]`));
  if (m) throw new Error(`${rel(to, f)} ссылается на снятый проект: ${m[0]}`);
}
const big = files.filter((f) => statSync(f).size > 25 * 2 ** 20);
if (big.length) throw new Error("больше 25 МБ: " + big.join(", "));
console.log(`готово: файлов ${files.length}, ${Math.round(files.reduce((s, f) => s + statSync(f).size, 0) / 2 ** 20)} МБ (предел Railway — 1 ГБ); снято: ${hidden.join(", ") || "ничего"}`);
