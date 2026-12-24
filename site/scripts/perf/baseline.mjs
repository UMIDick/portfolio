/**
 * Полный замер: ноутбук и телефон × первый и повторный заход × сценарий (части 1 и 2) и прогулка,
 * RUNS раз, медиана. Каждый запуск — отдельный Chrome (≈40–60 с).
 *   node scripts/perf/baseline.mjs run <папка> <main|low>   — все запуски на одной видеокарте;
 *     дорожки main (дискретная) и low (встроенная) можно запускать одновременно: видеокарты разные,
 *     процессоров хватает. Две дорожки на одной видеокарте разом — нельзя, замер соврёт.
 *   node scripts/perf/baseline.mjs sum <папка>              — медианы: сводка.json и сводка.md.
 *   RUNS=3, BASE=…, ONLY=ноутбук|телефон — см. ниже. Готовые файлы не переснимаются (можно продолжить).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [cmd, dir, gpu = "main"] = process.argv.slice(2);
const RUNS = Number(process.env.RUNS ?? 3);
mkdirSync(dir, { recursive: true });

if (cmd === "run") {
  for (let run = 1; run <= RUNS; run++)
    for (const [dev, env, script] of [["ноутбук", { LAPTOP: "1" }, "smooth.mjs"], ["телефон", { MOBILE: "1" }, "mobile.mjs"]]) {
      if (process.env.ONLY && process.env.ONLY !== dev) continue;
      // Первый заход — чистый профиль; повторный — сразу следом тем же профилем (кэш файлов и шейдеров)
      for (const [part, file] of [["1", script], ["2", script], ["прогулка", "walk.mjs"]])
        for (const visit of ["первый", "повторный"]) {
          const json = path.resolve(dir, `${dev} ${gpu} ${visit} ${part} — ${run}.json`);
          if (existsSync(json)) continue;
          const tmp = path.join(dir, `.${dev}-${gpu}.json`);
          const r = spawnSync(process.execPath, [path.join(here, file)], {
            env: { ...process.env, ...env, HEADLESS: "1", GPU: gpu, PORT: gpu === "low" ? "9371" : "9372", PROFILE: `base-${gpu}-${env.LAPTOP ? "l" : "m"}-${part === "прогулка" ? "w" : part}`, PART: part, JSON: tmp, ...(visit === "первый" ? { COLD: "1" } : { COLD: "" }) },
            encoding: "utf8",
            timeout: 180000,
          });
          const ok = r.status === 0;
          if (ok) writeFileSync(json, readFileSync(tmp));
          console.log(new Date().toLocaleTimeString("ru"), path.basename(json), ok ? "ок" : "СБОЙ " + (r.stderr || "").split("\n").filter(Boolean).slice(0, 6).join(" | "));
        }
    }
}

if (cmd === "sum") {
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
  const groups = new Map();
  for (const f of readdirSync(dir)) {
    const m = f.match(/^(ноутбук|телефон) (main|low) (первый|повторный) (.+) — (\d+)\.json$/);
    if (!m) continue;
    const j = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
    j.steps.forEach((s, i) => {
      const k = `${m[1]}|${m[2]}|${m[3]}`;
      if (!groups.has(k)) groups.set(k, new Map());
      const sk = `${m[4]}#${String(i).padStart(2, "0")}#${s.name}`;
      if (!groups.get(k).has(sk)) groups.get(k).set(sk, []);
      groups.get(k).get(sk).push(s);
    });
  }
  const sum = {};
  let md = "# Замер плавности: медиана по запускам\n\nХудший кадр, мс (в скобках — сколько кадров дольше 33 мс). main — видеокарта ПК, low — встроенная.\n";
  for (const dev of ["ноутбук", "телефон"]) {
    const cols = ["main|первый", "main|повторный", "low|первый", "low|повторный"].filter((c) => groups.has(`${dev}|${c}`));
    if (!cols.length) continue;
    const names = [];
    for (const c of cols) for (const sk of [...groups.get(`${dev}|${c}`).keys()].sort()) if (!names.includes(sk)) names.push(sk);
    md += `\n## ${dev}\n\n| Шаг | ${cols.map((c) => c.replace("|", ", ")).join(" | ")} |\n|---|${cols.map(() => "---").join("|")}|\n`;
    for (const sk of names.sort()) {
      const cells = cols.map((c) => {
        const list = groups.get(`${dev}|${c}`).get(sk);
        if (!list) return "—";
        const r = { worst: med(list.map((s) => s.worst[0] ?? 0)), over33: med(list.map((s) => s.over33)), over50: med(list.map((s) => s.over50)), over: med(list.map((s) => s.over)), runs: list.map((s) => s.worst[0] ?? 0) };
        if (list[0].firstRoom) (r.firstRoom = med(list.map((s) => s.firstRoom))), (r.mb = med(list.map((s) => s.mb)));
        ((sum[dev] ??= {})[c.replace("|", ", ")] ??= {})[sk.split("#")[2]] = r;
        return `${r.worst} (${r.over33})${r.firstRoom ? ` · комната ${(r.firstRoom / 1000).toFixed(1)} с` : ""}`;
      });
      md += `| ${sk.split("#")[2]} | ${cells.join(" | ")} |\n`;
    }
  }
  writeFileSync(path.join(dir, "сводка.json"), JSON.stringify(sum, null, 1));
  writeFileSync(path.join(dir, "сводка.md"), md);
  console.log(md);
}
