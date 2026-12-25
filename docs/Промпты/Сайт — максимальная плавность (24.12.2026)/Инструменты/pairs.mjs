// Полный парный замер двух сборок: те же заходы, что baseline.mjs, но «до» и «после» чередуются в один час.
//   node pairs.mjs <папка до> <папка после> <main|low>   (из site/; потом baseline.mjs sum <папка> для каждой)
// Перед каждым заходом ждёт свободного процессора (меньше QUIET %, по умолчанию 35, не дольше 4 мин), а если чужая
// работа мешала во время захода (в среднем больше BUSY %, 45) — переснимает, до двух раз. Готовое не переснимает.
// OLD, NEW — адреса; NEW_PHONE — адрес для телефона (сервер с NO_DIP=1); RUNS=3; ONLY=ноутбук|телефон; SIDE=old|new — только одна сборка.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
const [oldDir, newDir, gpu = "low"] = process.argv.slice(2);
const { OLD = "http://localhost:3022", NEW = "http://localhost:3024", NEW_PHONE = NEW, RUNS = 3, QUIET = 35, BUSY = 45, ONLY } = process.env;
const perf = path.resolve("scripts/perf");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const snap = () => os.cpus().reduce((a, { times: t }) => [a[0] + t.idle, a[1] + t.idle + t.user + t.sys + t.irq + t.nice], [0, 0]);
const busy = (a, b) => Math.round(100 * (1 - (b[0] - a[0]) / (b[1] - a[1])));
const calm = async () => { for (const t = Date.now(); Date.now() - t < 240000; ) { const a = snap(); await sleep(2500); if (busy(a, snap()) < QUIET) return; } };
for (const dir of [oldDir, newDir]) mkdirSync(dir, { recursive: true });
for (let run = 1; run <= RUNS; run++)
  for (const [dev, env, script] of [["ноутбук", { LAPTOP: "1" }, "smooth.mjs"], ["телефон", { MOBILE: "1" }, "mobile.mjs"]])
    for (const [part, file] of [["1", script], ["2", script], ["прогулка", "walk.mjs"]])
      for (const side of run % 2 ? ["old", "new"] : ["new", "old"])
        for (const visit of ["первый", "повторный"]) {
          if ((ONLY && ONLY !== dev) || (process.env.SIDE && process.env.SIDE !== side)) continue;
          const json = path.resolve(side === "old" ? oldDir : newDir, `${dev} ${gpu} ${visit} ${part} — ${run}.json`);
          if (existsSync(json)) continue;
          let best = null;
          for (let go = 0; go < 3; go++) {
            await calm();
            const tmp = path.resolve(newDir, `.${gpu}.json`);
            const a = snap(); let err = "";
            const code = await new Promise((r) => {
              const p = spawn(process.execPath, [path.join(perf, file)], { env: { ...process.env, ...env, HEADLESS: "1", GPU: gpu, BASE: side === "old" ? OLD : dev === "телефон" ? NEW_PHONE : NEW, PORT: gpu === "low" ? "9371" : "9372", PROFILE: `pair-${gpu}-${side}-${dev === "ноутбук" ? "l" : "m"}-${part === "прогулка" ? "w" : part}`, PART: part, JSON: tmp, COLD: visit === "первый" ? "1" : "" }, stdio: ["ignore", "ignore", "pipe"] });
              p.stderr.on("data", (x) => (err += x)); const k = setTimeout(() => p.kill(), 180000); p.on("exit", (c) => (clearTimeout(k), r(c)));
            });
            const load = busy(a, snap());
            console.log(new Date().toLocaleTimeString("ru"), side, path.basename(json), code === 0 ? "ок" : "СБОЙ " + err.split("\n").filter(Boolean).slice(0, 4).join(" | "), `загрузка ${load} %`);
            if (code === 0 && (!best || load < best.load)) best = { load, text: readFileSync(tmp) };
            if (best && best.load <= BUSY) break;
          }
          if (best) writeFileSync(json, best.text);
        }
