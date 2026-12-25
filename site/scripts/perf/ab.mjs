/**
 * Парный замер двух сборок: прогоны чередуются (до, после, до, после…), поэтому шум от других программ
 * ложится на обе одинаково. Печатает медианы худшего кадра и число кадров дольше порога по шагам.
 *   LAPTOP=1 | MOBILE=1  GPU=low  RUNS=3  PART=home|1|2  node scripts/perf/ab.mjs <адрес «до»> <адрес «после»> [папка]
 * SCRIPT=trans.mjs — только переходы между страницами. VISITS=первый,повторный. Сервер сборки — serve-static.mjs. Две дорожки одновременно — только на разных
 * видеокартах (GPU=low и GPU=main) и с разными PORT.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [a, b, dir = path.join(here, "../../.perf/ab")] = process.argv.slice(2);
const RUNS = Number(process.env.RUNS ?? 3);
const MOBILE = !!process.env.MOBILE;
const visits = (process.env.VISITS ?? "первый,повторный").split(",");
mkdirSync(dir, { recursive: true });
const limit = MOBILE ? 50 : 33;
const res = {}; // шаг → «заход|сборка» → [шаги]
for (let run = 1; run <= RUNS; run++)
  for (const [name, base] of [["до", a], ["после", b]])
    for (const visit of ["первый", "повторный"]) {
      if (visit === "повторный" && !visits.includes(visit)) continue;
      // Повторному заходу нужен первый (кэш), даже если его не просили
      const json = path.join(dir, `${MOBILE ? "телефон" : "ноутбук"} ${name} ${visit} ${run}.json`);
      const r = spawnSync(process.execPath, [path.join(here, process.env.SCRIPT ?? (MOBILE ? "mobile.mjs" : "smooth.mjs"))], {
        env: { ...process.env, BASE: base, HEADLESS: "1", JSON: json, PROFILE: `ab-${process.env.LANE ?? ""}${MOBILE ? "m" : "l"}-${name === "до" ? "a" : "b"}`, COLD: visit === "первый" ? "1" : "" },
        encoding: "utf8",
        timeout: 180000,
      });
      if (r.status !== 0) {
        console.log("СБОЙ", name, visit, run, (r.stderr || r.stdout).split("\n").filter(Boolean).slice(0, 3).join(" | "));
        continue;
      }
      if (!visits.includes(visit)) continue;
      for (const s of JSON.parse(readFileSync(json, "utf8")).steps) ((res[s.name] ??= {})[`${visit}|${name}`] ??= []).push(s);
    }
const med = (l) => [...l].sort((x, y) => x - y)[Math.floor((l.length - 1) / 2)];
const cell = (l) => (l ? `${med(l.map((s) => s.worst[0] ?? 0))} (${med(l.map((s) => s.long.filter((x) => x.ms > limit).length))}) [${l.map((s) => s.worst[0] ?? 0).join(" ")}]` : "—");
console.log(`худший кадр, мс (сколько кадров дольше ${limit}) [по прогонам]`);
for (const [step, by] of Object.entries(res)) {
  console.log(step);
  for (const v of visits) console.log(`   ${v.padEnd(10)} до ${cell(by[v + "|до"]).padEnd(26)} после ${cell(by[v + "|после"])}`);
}
