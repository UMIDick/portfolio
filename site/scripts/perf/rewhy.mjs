// Пересчитать причины по сохранённым трассировкам (KEEP_TRACE=1): node scripts/perf/rewhy.mjs <итог.json> <PROFILE>
import { readFileSync, writeFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { explain } from "./explain.mjs";
import { out } from "./driver.mjs";
const [file, prof] = process.argv.slice(2);
const r = JSON.parse(readFileSync(file, "utf8"));
r.steps.forEach((s, i) => {
  const tf = out(`trace-${prof}-${i + 1}.json`);
  if (!s.long.length || !existsSync(tf)) return;
  // Время шага: у загрузки — с начала документа, у остальных — с отметки step
  const isLoad = /загрузка/.test(s.name);
  const why = explain(tf, "", 0, s.long.map((l) => ({ ms: l.ms, t: l.at + l.ms, rel: !isLoad })));
  s.long.forEach((l, k) => (l.why = why[k]));
});
writeFileSync(file, JSON.stringify(r, null, 1));
for (const s of r.steps) { if (!s.long.length) continue; console.log(`\n## ${s.name}`); for (const l of s.long) console.log(`${l.ms}@${l.at} ${l.why?.short ?? ""}${l.why?.stacks?.length ? `\n     JS: ${l.why.stacks.slice(0, 2).join(" | ")}` : ""}`); }
