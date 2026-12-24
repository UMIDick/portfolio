// программы видеокарты по времени и сколько собиралась каждая: node programs.mjs <trace.json> (трассировка с SKIA=1 KEEP_TRACE=1)
import { readFileSync } from "node:fs"; import { pipelineName } from "file:///C:/Claude/portfolio/site/scripts/perf/explain.mjs";
const { traceEvents: ev } = JSON.parse(readFileSync(process.argv[2], "utf8")); let t0 = Infinity; for (const e of ev) if (e.ts > 0 && e.ph === "X" && e.ts < t0) t0 = e.ts;
const l = [...ev.filter((e) => e.name === "createGraphicsPipeline").map((e) => [e.ts, "gpu " + pipelineName(e.args?.desc ?? "?").slice(0, 150)]), ...ev.filter((e) => /RunWorkerTask/.test(e.name) && e.dur > 15000).map((e) => [e.ts, `        компиляция ${Math.round(e.dur / 1000)} мс (до ${Math.round((e.ts + e.dur - t0) / 1000)})`])].sort((a, b) => a[0] - b[0]);
for (const [ts, s] of l) console.log(String(Math.round((ts - t0) / 1000)).padStart(6), s);
