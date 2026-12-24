// node win.mjs <trace> [порог мс] — длинные задачи главного потока: дерево событий и функции V8 внутри
import { readFileSync } from "node:fs"; import { pipelineName } from "file:///C:/Claude/portfolio/site/scripts/perf/explain.mjs";
const { traceEvents: ev } = JSON.parse(readFileSync(process.argv[2], "utf8")); const TH = Number(process.argv[3] ?? 30) * 1000;
let t0 = Infinity; for (const e of ev) if (e.ts > 0 && e.ph === "X" && e.ts < t0) t0 = e.ts; const at = (t) => ((t - t0) / 1000).toFixed(0).padStart(6);
const cnt = new Map(); for (const e of ev) if (e.name === "FireAnimationFrame" || e.name === "UpdateLayoutTree") cnt.set(`${e.pid}:${e.tid}`, (cnt.get(`${e.pid}:${e.tid}`) ?? 0) + 1);
const [pid, tid] = [...cnt].sort((a, b) => b[1] - a[1])[0][0].split(":").map(Number);
const nodes = new Map(), samples = []; let start = null, t = 0;
const pids = ev.filter((e) => e.name === "Profile" && e.pid === pid && e.tid === tid).map((e) => e.id);
for (const e of ev.filter((e) => e.pid === pid && pids.includes(e.id) && /^Profile(Chunk)?$/.test(e.name)).sort((a, b) => a.ts - b.ts)) { if (e.name === "Profile") { t = e.args.data.startTime; continue; } const p = e.args.data; for (const n of p.cpuProfile?.nodes ?? []) nodes.set(n.id, n); (p.cpuProfile?.samples ?? []).forEach((s, i) => { t += p.timeDeltas?.[i] ?? 0; samples.push([t, s, p.timeDeltas?.[i + 1] ?? 0]); }); }
const tasks = ev.filter((e) => e.pid === pid && e.tid === tid && e.ph === "X" && e.name === "RunTask" || (e.pid === pid && e.tid === tid && /ThreadControllerImpl::RunTask/.test(e.name))).filter((e) => e.dur > TH).sort((a, b) => a.ts - b.ts);
const main = ev.filter((e) => e.pid === pid && e.tid === tid && e.ph === "X" && e.dur > 4000);
for (const k of tasks) { console.log(at(k.ts), "ЗАДАЧА", (k.dur / 1000).toFixed(0)); for (const e of main.filter((e) => e !== k && e.ts >= k.ts && e.ts < k.ts + k.dur).sort((a, b) => a.ts - b.ts).slice(0, 14)) console.log("        ", (e.dur / 1000).toFixed(0).padStart(4), e.name, e.args?.data?.functionName ?? "", (e.args?.data?.url ?? "").split("/").pop(), e.args?.elementCount ?? "");
  const by = new Map(); for (const [ts, s, d] of samples) if (ts >= k.ts && ts < k.ts + k.dur) { let n = nodes.get(s); const stack = []; while (n) { stack.push(`${n.callFrame.functionName || "?"}@${(n.callFrame.url || "").split("/").pop().slice(0, 9)}:${n.callFrame.columnNumber}`); n = nodes.get(n.parent); } const key = stack.slice(0, 4).join(" < "); by.set(key, (by.get(key) ?? 0) + d / 1000); }
  for (const [s, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 7)) console.log("          f", v.toFixed(0).padStart(3), s); }
if (process.env.PIPES) for (const e of ev.filter((e) => e.name === "createGraphicsPipeline").sort((a, b) => a.ts - b.ts)) console.log(at(e.ts), "gpu", ((e.dur ?? 0) / 1000).toFixed(0).padStart(4), pipelineName(e.args?.desc ?? "?").slice(0, 170));
