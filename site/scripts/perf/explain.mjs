/**
 * Причина длинного кадра по трассировке Chrome (вызывается из steps.mjs при TRACE=1; отдельно —
 * node scripts/perf/explain.mjs <trace-N.json> <от, мс> <до, мс>, время от начала шага).
 * Для окна кадра считает СОБСТВЕННОЕ время событий (без вложенных) по потокам:
 *   main — главный поток страницы: стили, раскладка, отрисовка (paint), JS, WebGL, сборка мусора, разбор HTML…;
 *   gpu — главный поток видеопроцесса: растр плиток, шейдеры, вывод кадра (present);
 *   shader — рабочие потоки видеопроцесса, где ANGLE/Dawn компилирует шейдеры;
 *   raster — рабочие потоки страницы: раскодирование картинок и растр.
 * JS делится по функциям профилем V8 (JSPROF=1), пересчёты стилей — с числом элементов.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MAIN = [
  ["стили", /^(UpdateLayoutTree|Document::(updateStyle|recalcStyle|UpdateStyle)|StyleEngine|ParseAuthorStyleSheet|InvalidateLayout|ScheduleStyleRecalculation)/],
  ["раскладка", /^(Layout|LocalFrameView::(layout|performLayout|RunStyleAndLayout)|IntersectionObserver|HitTest|ResizeObserver)/],
  ["отрисовка", /^(Paint|PrePaint|Layerize|UpdateLayer|Commit|CompositeLayers|LocalFrameView::RunP|LayerTreeHost|PaintArtifactCompositor|PaintImage|DecodeLazy|GraphicsContext)/],
  ["мусор (GC)", /GC|V8\.GC|BlinkGC|CppGC|ThreadState::/],
  ["компиляция JS", /^(v8\.compile|V8\.Compile|v8\.produceCache|v8\.evaluateModule|EvaluateScript|V8\.ScriptCompiler|v8\.deserialize)/],
  ["JS", /^(FunctionCall|v8\.run|v8\.callFunction|RunMicrotasks|FireAnimationFrame|TimerFire|EventDispatch|BlinkScheduler_PerformMicrotask|XHR|V8\.|FireIdleCallback|v8\.)/],
  ["разбор HTML", /^(ParseHTML|HTMLDocumentParser|HTMLParser)/],
  ["раскодирование картинок", /Decode/],
  ["ожидание видеопроцесса", /WaitFor|CommandBufferProxy|GLES2|GpuChannelHost|WebGL|DrawingBuffer/],
];
const GPU = [
  ["вывод кадра (present)", /Present|SwapBuffers|ScheduleOverlays|SkiaOutputDevice|Graphics\.Pipeline/],
  ["шейдеры", /[Ss]hader|Program|Pipeline(Create|Cache)|GrGL|Compile/],
  ["компоновка", /FinishPaintRenderPass|DrawRenderPass|SkiaOutputSurface/],
  ["растр страницы", /Raster|DoEndRaster/],
  ["картинки в видеопамять", /Upload|TransferCache|SharedImage|WritePixels|Texture/],
  ["команды WebGL/холста", /CommandBuffer|DoCommands|GPUTask|GLES2Decoder|ExecuteDeferred/],
];
const group = (rules, name) => rules.find(([, re]) => re.test(name))?.[0] ?? "прочее";

/** Собственное время событий потока в окне [a, b] (мкс): имя → мкс. list — события X по возрастанию ts. */
function selfTimes(list, a, b) {
  const own = new Map();
  const stack = [];
  const clip = (s, e) => Math.max(0, Math.min(e, b) - Math.max(s, a));
  const pop = () => {
    const e = stack.pop();
    own.set(e.name, (own.get(e.name) ?? 0) + Math.max(0, clip(e.ts, e.end) - e.child));
    if (stack.length) stack.at(-1).child += clip(e.ts, e.end);
  };
  for (const e of list) {
    if (e.ts >= b) break;
    if (e.ts + e.dur <= a) continue;
    while (stack.length && stack.at(-1).end <= e.ts) pop();
    stack.push({ name: e.name, ts: e.ts, end: e.ts + e.dur, child: 0 });
  }
  while (stack.length) pop();
  return own;
}

const parsed = { file: null };
function parse(file) {
  if (parsed.file === file) return parsed;
  const { traceEvents: ev } = JSON.parse(readFileSync(file, "utf8"));
  const th = new Map();
  const pr = new Map();
  for (const e of ev) {
    if (e.name === "thread_name") th.set(`${e.pid}:${e.tid}`, e.args.name);
    if (e.name === "process_name") pr.set(e.pid, e.args.name);
  }
  // Наша страница — процесс с отметкой шага
  const mark = ev.find((e) => /^step:/.test(e.name) && e.args?.data?.startTime !== undefined);
  const lanes = { main: [], gpu: [], skia: [], shader: [], raster: [] };
  for (const e of ev) {
    if (e.ph !== "X" || !e.dur) continue;
    const p = pr.get(e.pid);
    const t = th.get(`${e.pid}:${e.tid}`) ?? "";
    if (e.pid === mark.pid && t === "CrRendererMain") lanes.main.push(e);
    else if (e.pid === mark.pid && /ThreadPool|CompositorTileWorker/.test(t)) lanes.raster.push(e);
    else if (p === "GPU Process" && t === "CrGpuMain") (/skia/.test(e.cat ?? "") ? lanes.skia : lanes.gpu).push(e);
    else if (p === "GPU Process" && /ThreadPool/.test(t)) lanes.shader.push(e);
  }
  for (const l of Object.values(lanes)) l.sort((x, y) => x.ts - y.ts || y.dur - x.dur);
  // Профиль V8 главного потока: узлы и отсчёты
  const nodes = new Map();
  const samples = [];
  const prof = ev.filter((e) => e.name === "Profile" && e.pid === mark.pid);
  const ids = new Set(prof.map((e) => e.id));
  let clock = new Map(prof.map((e) => [e.id, e.args.data.startTime]));
  for (const e of ev) {
    if (e.name !== "ProfileChunk" || !ids.has(e.id)) continue;
    const c = e.args.data.cpuProfile ?? {};
    for (const n of c.nodes ?? []) nodes.set(`${e.id}:${n.id}`, { ...n, key: e.id });
    const dt = e.args.data.timeDeltas ?? [];
    (c.samples ?? []).forEach((s, i) => {
      const t = clock.get(e.id) + (dt[i] ?? 0);
      clock.set(e.id, t);
      samples.push({ t, id: `${e.id}:${s}` });
    });
  }
  samples.sort((x, y) => x.t - y.t);
  return Object.assign(parsed, { file, mark, lanes, nodes, samples });
}

const fnName = (n) => {
  const c = n.callFrame;
  const src = (c.url || "").split("/").pop();
  return `${c.functionName || "(без имени)"}${src ? `@${src}:${c.columnNumber}` : ""}`;
};

/** Описание программы Graphite коротко: фигура + заливка («AnalyticRRect + LinearGradient4»). */
export const pipelineName = (desc) => {
  const [, shape = desc, paint = ""] = desc.match(/^RP\(.*?\)\s*\+\s*(.*?)\s*\+\s*(.*)$/) ?? [];
  return `${shape.replace("RenderStep", "")} + ${paint.replace(/\s+/g, " ").trim().slice(0, 90)}`;
};

/** Разбор окна [a, b] в мкс трассировки. */
export function analyse(p, a, b) {
  const ms = (us) => Math.round(us / 1000);
  const sum = (own, rules) => {
    const g = new Map();
    for (const [n, us] of own) if (!/RunTask|DoWork|Receive mojo|Scheduler::|SimpleWatcher|BeginMainFrame|WillBeginMainFrame/.test(n)) g.set(group(rules, n), (g.get(group(rules, n)) ?? 0) + us);
    return [...g].sort((x, y) => y[1] - x[1]).filter(([, us]) => us >= 2000).map(([n, us]) => [n, ms(us)]);
  };
  const busy = (list) => {
    let end = a;
    let t = 0;
    for (const e of list) {
      if (e.ts >= b) break;
      const s = Math.max(e.ts, end);
      const x = Math.min(e.ts + e.dur, b);
      if (x > s) (t += x - s), (end = x);
    }
    return ms(t);
  };
  const mainOwn = selfTimes(p.lanes.main, a, b);
  const gpuOwn = selfTimes(p.lanes.gpu.filter((e) => !/VSync/.test(e.name)), a, b);
  const main = sum(mainOwn, MAIN);
  const gpu = sum(gpuOwn, GPU);
  const shader = busy(p.lanes.shader.filter((e) => /RunWorkerTask|[Ss]hader|Compile/.test(e.name)));
  const byWorker = new Map();
  for (const e of p.lanes.raster) if (e.ts < b && e.ts + e.dur > a && /^(Decode Image|Decode LazyPixelRef|RasterTask)$/.test(e.name)) byWorker.set(e.name, (byWorker.get(e.name) ?? 0) + Math.min(e.ts + e.dur, b) - Math.max(e.ts, a));
  // SKIA=1: какие эффекты потребовали новую программу шейдера (Skia Graphite, Chrome ≥ 150 на Windows
  // пишет описание в createGraphicsPipeline; прежних событий GrGLProgramBuilder там больше нет)
  const ops = new Map();
  for (const e of p.lanes.skia) {
    if (e.name !== "createGraphicsPipeline" || e.ts >= b + 2000 || e.ts + e.dur <= a - 2000) continue;
    const n = pipelineName(e.args?.desc ?? "?");
    ops.set(n, (ops.get(n) ?? 0) + 1);
  }
  const styles = p.lanes.main.filter((e) => e.name === "UpdateLayoutTree" && e.ts < b && e.ts + e.dur > a && e.dur > 3000).map((e) => `${ms(e.dur)} мс / ${e.args?.elementCount ?? "?"} эл.`);
  const layouts = p.lanes.main.filter((e) => e.name === "Layout" && e.ts < b && e.ts + e.dur > a && e.dur > 3000).map((e) => `${ms(e.dur)} мс / ${e.args?.beginData?.dirtyObjects ?? "?"} из ${e.args?.beginData?.totalObjects ?? "?"}`);
  // JS: собственное время функций и ближайшая «наша» функция над встроенной
  const self = new Map();
  const callers = new Map();
  for (let i = 0; i < p.samples.length; i++) {
    const s = p.samples[i];
    if (s.t < a || s.t >= b) continue;
    const dur = Math.min((p.samples[i + 1]?.t ?? s.t) - s.t, 20000);
    const n = p.nodes.get(s.id);
    if (!n || /^\((idle|root)\)$/.test(n.callFrame.functionName)) continue;
    self.set(fnName(n), (self.get(fnName(n)) ?? 0) + dur);
    const chain = [];
    for (let q = n; q && chain.length < 3; q = p.nodes.get(`${n.key}:${q.parent}`)) if (q.callFrame.url) chain.push(fnName(q));
    if (chain.length) callers.set(chain.join(" ← "), (callers.get(chain.join(" ← ")) ?? 0) + dur);
  }
  const top = (m, k) => [...m].sort((x, y) => y[1] - x[1]).slice(0, k).filter(([, us]) => us >= 2000).map(([n, us]) => `${n} ${ms(us)}`);
  const r = {
    main: Object.fromEntries(main), mainBusy: busy(p.lanes.main), gpu: Object.fromEntries(gpu), gpuBusy: busy(p.lanes.gpu.filter((e) => !/VSync/.test(e.name))),
    shader, shaderOps: [...ops].map(([n, c]) => `${n} ×${c}`), raster: Object.fromEntries([...byWorker].map(([n, us]) => [n, ms(us)])), styles, layouts, js: top(self, 6), stacks: top(callers, 4),
  };
  const len = (b - a) / 1000;
  const lead =
    r.mainBusy >= len * 0.6 ? "главный поток" : shader >= len * 0.35 || r.gpu["шейдеры"] >= len * 0.35 ? "шейдеры" : r.gpuBusy >= len * 0.6 ? "видеопроцесс" : r.mainBusy >= r.gpuBusy ? "смешанно, больше главный поток" : "смешанно, больше видеопроцесс";
  r.lead = lead;
  r.short = `${lead}: main ${r.mainBusy} [${main.slice(0, 5).map(([n, v]) => `${n} ${v}`).join(", ")}] · gpu ${r.gpuBusy} [${gpu.slice(0, 3).map(([n, v]) => `${n} ${v}`).join(", ")}]${shader ? ` · компиляция шейдеров ${shader}${ops.size ? ` (${r.shaderOps.slice(0, 4).join(", ")})` : ""}` : ""}${styles.length ? ` · стили: ${styles.slice(0, 4).join("; ")}` : ""}`;
  return r;
}

/** long — длинные кадры шага: {t — время кадра (performance.now), ms}. */
export function explain(file, markName, start, long) {
  const p = parse(file);
  const off = p.mark.ts - p.mark.args.data.startTime * 1000;
  // rel — время от отметки шага (пересчёт по сохранённой трассировке, rewhy.mjs), иначе — performance.now()
  return long.map((l) => ((o) => analyse(p, o + (l.t - l.ms) * 1000, o + l.t * 1000))(l.rel ? p.mark.ts : off));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [file, from, to] = process.argv.slice(2);
  const p = parse(file);
  const r = analyse(p, p.mark.ts + from * 1000, p.mark.ts + to * 1000);
  console.log(JSON.stringify(r, null, 1));
}
