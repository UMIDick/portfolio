// Дерево событий главного потока в окне: node tree.mjs <trace.json> <от, мс> <до, мс> [мин. длительность]
import { readFileSync } from "node:fs";
const [f, a, b, min = "3"] = process.argv.slice(2);
const j = JSON.parse(readFileSync(f, "utf8")); const ev = j.traceEvents ?? j;
const mark = ev.find((e) => /^step:/.test(e.name)); const t0 = mark.ts; const key = (e) => e.pid + ":" + e.tid;
const main = key(mark);
const L = ev.filter((e) => e.ph === "X" && key(e) === main && e.dur >= min * 1000 && e.ts >= t0 + a * 1000 && e.ts <= t0 + b * 1000).sort((x, y) => x.ts - y.ts || y.dur - x.dur);
const st = [];
for (const e of L) {
  while (st.length && st.at(-1).ts + st.at(-1).dur <= e.ts) st.pop();
  if (/RunTask|ThreadControllerImpl|BeginMainThreadFrame$|SimpleWatcher|Receive mojo|Scheduler::|v8.callFunction/.test(e.name)) { st.push(e); continue; }
  const d = e.args?.data ?? {}; const x = [e.args?.elementCount && e.args.elementCount + " эл.", e.args?.beginData?.dirtyObjects !== undefined && `грязных ${e.args.beginData.dirtyObjects}/${e.args.beginData.totalObjects}${e.args.beginData.partialLayout ? " частично" : ""}`, d.functionName && `${d.functionName}@${(d.url ?? "").split("/").pop().slice(0, 14)}:${d.lineNumber}:${d.columnNumber}`, d.type].filter(Boolean).join(" ");
  console.log(`${String(Math.round((e.ts - t0) / 1000)).padStart(5)} ${"  ".repeat(st.filter((s) => !/RunTask|ThreadController/.test(s.name)).length)}${e.name} ${(e.dur / 1000).toFixed(1)} ${x}`);
  st.push(e);
}
