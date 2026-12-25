/**
 * Настройка прогулки под сайт: вызовы `__pf.*` в копию движка вставляет patches.mjs (зачем каждый — там же).
 * Классический скрипт в <head> страницы прогулки, раньше движка. Картинку не меняет: те же модели, свет и чёткость в покое.
 *
 * Прогулка внутри сайта — в <iframe>. Имя окна «pf-wait» = страница сайта готовит её заранее, посетитель ещё не вошёл:
 * грузится только первая комната и лёгкие копии остальных, экран загрузки не уходит, анимации стоят.
 * Сообщения: сайт → прогулка { pf: "enter" | "go" | "hold", on }, прогулка → сайт { pf: "may" | "ready" | "shared" }.
 */
(() => {
  const CFG = /*CFG*/ {};
  const now = () => performance.now();
  const child = window.parent !== window;
  const tell = (m) => child && window.parent.postMessage(m, location.origin);
  let entered = !(child && window.name === "pf-wait");
  let held = null; // [прогулка, причина] — всё готово, ждём входа
  let hold = false; // на сайте открыт чертёж или рендер: сеть — ему
  let wake = [];
  const change = () => { for (const f of wake.splice(0)) f(); };
  const changed = () => new Promise((r) => wake.push(r));
  const pf = (window.__pf = { v: CFG.ver, logo: CFG.logo, means: {}, info: { gpu: 0, motion: 0 } });

  // Уступить место кадрам: без задержки в 4 мс, которую setTimeout набирает во вложенных вызовах
  const ch = new MessageChannel();
  const turns = [];
  ch.port1.onmessage = () => turns.shift()?.();
  const turn = () => new Promise((r) => (turns.push(r), ch.port2.postMessage(0)));
  const SLICE = 7;

  // ---------------------------------------------------------------- вход
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent || e.origin !== location.origin || !e.data?.pf) return;
    const m = e.data;
    if (m.pf === "hold") hold = !!m.on;
    if (m.pf === "enter" && !entered) {
      entered = true;
      window.name = "";
      document.documentElement.classList.remove("pf-wait");
      const h = held;
      held = null;
      if (h && !h[0].dead) h[0].ldReveal(h[1]);
      window.focus();
    }
    if (m.pf === "go") pf.asked = false;
    change();
  });
  /** Можно ли начать тяжёлый шаг: до входа — когда на странице сайта тихо. */
  const may = async () => {
    if (entered) return;
    pf.asked = true;
    tell({ pf: "may" });
    while (!entered && pf.asked) await changed();
  };

  /** Запуск движка: адреса первых файлов — сразу, скрипт — когда можно. */
  pf.boot = async (src) => {
    const touch = matchMedia("(pointer: coarse)").matches;
    let q = null;
    try { q = localStorage.getItem("su.w3q"); } catch {}
    q = new URLSearchParams(location.search).get("w3q") ?? q;
    const phone = q === "high" ? false : q === "phone" ? true : touch;
    // Общий поток со страницей сайта (браузер не понял Document-Isolation-Policy): заранее ничего не запускаем
    if (!entered && !window.crossOriginIsolated) return tell({ pf: "shared" });
    if (!entered) document.documentElement.classList.add("pf-wait");
    const link = (o) => document.head.append(Object.assign(document.createElement("link"), o));
    await may();
    for (const u of CFG.modules ?? []) link({ rel: "modulepreload", href: u });
    for (const u of CFG.json ?? []) link({ rel: "preload", as: "fetch", crossOrigin: "anonymous", href: u });
    const first = CFG.first?.[phone ? "phone" : "pc"] ?? [];
    for (const u of first) start(u);
    const s = document.createElement("script");
    s.type = "module";
    s.crossOrigin = "anonymous";
    s.src = src;
    document.head.append(s);
    // Лёгкие копии остальных комнат — сразу следом за первой: иначе каждая ждёт, пока разберётся предыдущая
    Promise.all(first.map((u) => ahead.get(new URL(u, location.href).href)?.done)).then(() => {
      for (const u of CFG.rest?.[phone ? "phone" : "pc"] ?? []) start(u);
    });
  };

  // ---------------------------------------------------------------- сеть
  /** Файлы, начатые заранее: адрес → { res: Promise<Response>, done: Promise } (отдаются один раз). */
  const ahead = new Map();
  const free = async () => { while (hold && !entered) await changed(); };
  const start = (u) => {
    const url = new URL(u, location.href).href;
    if (ahead.has(url)) return;
    const got = (async () => {
      await free();
      const r = await realFetch(url);
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r;
    })();
    // Тело читаем сразу: непрочитанный ответ остановился бы на первых сотнях килобайт
    const body = got.then(async (r) => {
      const [a, b] = r.body ? r.body.tee() : [null, null];
      const res = new Response(a, { status: r.status, headers: r.headers });
      const done = b ? drain(b) : Promise.resolve();
      return { res, done };
    });
    const item = { res: body.then((x) => x.res), done: body.then((x) => x.done).catch(() => {}) };
    item.res.catch(() => {});
    ahead.set(url, item);
  };
  const drain = async (stream) => {
    const r = stream.getReader();
    for (;;) {
      if (hold) await free();
      if ((await r.read()).done) return;
    }
  };
  const realFetch = window.fetch.bind(window);
  const missing = new Set(CFG.missing ?? []);
  // Чего в копии для сайта нет (экскурсия, варианты, цены, замечания), движок узнаёт без похода в сеть
  window.fetch = (u, o) => {
    if (typeof u === "string" && missing.size) {
      const p = new URL(u, location.href).pathname;
      if (missing.has(p)) return Promise.resolve(new Response("", { status: 404 }));
    }
    return realFetch(u, o);
  };
  const take = (url) => {
    const key = new URL(url, location.href).href;
    const it = ahead.get(key);
    ahead.delete(key);
    return it?.res.catch(() => null);
  };
  pf.fetch = async (url, o) => (await take(url)) ?? realFetch(url, o);
  pf.read = async (reader) => {
    if (hold) await free();
    return reader.read();
  };

  // ---------------------------------------------------------------- очередь комнат
  /** true — подождали, выбрать следующую заново. Своя комната и лёгкие копии — сразу, полные остальные — после входа и в паузе. */
  pf.gate = async (mx, n) => {
    if (!entered) {
      if (n.kind === "lo" || mx.cur() === n.s) return await may(), false;
      while (!entered) await changed();
      return true;
    }
    if (n.kind === "lo" || mx.cur() === n.s) return false;
    const t = now();
    let waited = false;
    while (!mx.dead && (moving() || document.hidden) && (now() - t < 4000 || document.hidden)) {
      waited = true;
      await new Promise((r) => setTimeout(r, 120));
      // посетитель перешёл в комнату, где пока только лёгкая копия, — она теперь первая
      const c = mx.cur();
      if (c && !c.full && c !== n.s) return true;
    }
    return waited;
  };
  let movedAt = -1e9;
  const moving = () => now() - movedAt < 350;

  // ---------------------------------------------------------------- карты света
  const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const maps = new Set(); // { t, url } — чтобы вернуть картинку после потери видеоконтекста
  const bitmap = async (url) => {
    const r = await pf.fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return createImageBitmap(await r.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  };
  pf.tex = async (loader, url) => {
    if (!window.createImageBitmap || CFG.bake) return loader.loadAsync(url);
    try {
      const [t, b] = await Promise.all([loader.loadAsync(PIXEL), bitmap(url)]);
      t.image = b;
      t.needsUpdate = true;
      t.userData.pf = url.split("?")[0].split("/").pop();
      maps.add({ t, url });
      return t;
    } catch (e) {
      console.warn("прогулка: карта света обычным путём", e);
      return loader.loadAsync(url);
    }
  };
  pf.mean = (t, calc) => {
    const k = t.userData?.pf;
    if (k && CFG.means?.[k] !== undefined) return CFG.means[k];
    const v = calc(t);
    pf.means[(t.image?.currentSrc || t.image?.src || k || "?").split("?")[0].split("/").pop()] = v;
    return v;
  };
  // Копия текстуры делит картинку с исходной: новая версия — только у копии, иначе three.js заливает все 4096² заново
  pf.mark = (t) => { if (t.source.version > 0) t.version++; else t.needsUpdate = true; };
  pf.sameEve = (s) => (s.day && s.r.day && s.r.eve?.file === s.r.day.file ? s.day : null);

  // ---------------------------------------------------------------- нормали
  let pool = null;
  const jobs = new Map();
  const ready = new WeakMap();
  const workers = () => {
    if (pool || CFG.bake || !CFG.normals) return pool;
    pool = [];
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency ?? 2) - 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(CFG.normals, { type: "module" });
      w.onmessage = ({ data: [id, a] }) => (jobs.get(id)?.(a), jobs.delete(id));
      w.onerror = () => {
        // поток не завёлся — считаем по-старому
        pool = [];
        for (const f of jobs.values()) f(null);
        jobs.clear();
      };
      pool.push(w);
    }
    return pool;
  };
  let jobId = 0;
  pf.ahead = async (list) => {
    const p = workers();
    if (!p?.length) return;
    const seen = new Set();
    const all = [];
    const todo = list.filter(({ m, fluted }) => !fluted && !seen.has(m.geometry) && seen.add(m.geometry) && m.geometry.attributes.position?.array instanceof Float32Array && !m.geometry.attributes.position.isInterleavedBufferAttribute);
    // тяжёлые вперёд — потоки заняты поровну
    const size = (g) => g.index?.count ?? g.attributes.position.count;
    todo.sort((a, b) => size(b.m.geometry) - size(a.m.geometry));
    const load = p.map(() => 0);
    for (const { m } of todo) {
      const g = m.geometry;
      const i = load.indexOf(Math.min(...load));
      load[i] += size(g);
      all.push(new Promise((r) => {
        const id = ++jobId;
        jobs.set(id, r);
        p[i].postMessage([id, g.attributes.position.array, g.index?.array ?? null]);
      }).then((a) => a && ready.set(g, a)));
    }
    await Promise.all(all);
  };
  pf.normals = (geo, pos, calc) => {
    const a = ready.get(geo);
    ready.delete(geo);
    return a && a.length === pos.length ? a : calc(pos);
  };

  // ---------------------------------------------------------------- видеопамять
  pf.gl = (make, max) => {
    let r = make(false);
    // Меньше 24 бит глубины (редкие старые телефоны) — близкие поверхности мерцали бы: тогда как было
    if (max) {
      const gl = r.getContext();
      if (gl.getParameter(gl.DEPTH_BITS) < 24 || new URLSearchParams(location.search).get("pfd") === "log") {
        r.dispose();
        r.forceContextLoss();
        r = make(true);
      }
    }
    // Иначе three.js после сборки каждой программы ждёт видеокарту ради текста ошибок
    r.debug.checkShaderErrors = false;
    r.domElement.addEventListener("webglcontextlost", () => {
      for (const m of maps) m.t.source.data = null;
    });
    r.domElement.addEventListener("webglcontextrestored", async () => {
      for (const m of [...maps]) {
        try {
          m.t.image = await bitmap(m.url);
          m.t.needsUpdate = true;
        } catch {}
      }
      pf.w?.touch();
    });
    return r;
  };
  /** Комната до показа: программы, картинки, геометрия — в видеопамять кусками, между кадрами. */
  pf.warm = async (w, root) => {
    pf.w = w;
    await w.compileQuiet(root);
    if (w.dead || CFG.bake) return;
    const R = w.renderer;
    const T = w.dev().THREE;
    let t = now();
    const breathe = async () => {
      if (now() - t < SLICE) return !w.dead;
      await turn();
      t = now();
      return !w.dead;
    };
    const tex = new Set(), geo = new Set();
    root.traverse((m) => {
      if (!m.isMesh) return;
      geo.add(m.geometry);
      for (const x of [].concat(m.material)) for (const k of ["map", "alphaMap", "lightMap"]) if (x[k]?.image) tex.add(x[k]);
    });
    for (const x of tex) {
      R.initTexture(x);
      if (!(await breathe())) return;
    }
    // Раскодированная карта 4096² — 64 МБ обычной памяти: в видеопамяти она уже есть
    for (const m of maps) if (R.properties.get(m.t.source).__version === m.t.source.version && m.t.source.data?.close) m.t.source.data.close();
    for (const p of [...(R.info.programs ?? [])]) {
      if (p.__pf || !p.isReady()) continue;
      p.__pf = 1;
      p.getUniforms();
      p.getAttributes();
      if (!(await breathe())) return;
    }
    const S = (w.__pfs ??= (() => {
      const s = new T.Scene();
      const m = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
      m.frustumCulled = false;
      s.add(m);
      return { s, m, c: new T.PerspectiveCamera(), rt: new T.WebGLRenderTarget(1, 1, { depthBuffer: false }) };
    })());
    for (const g of geo) {
      const { start, count } = g.drawRange;
      g.setDrawRange(0, 3);
      S.m.geometry = g;
      const prev = R.getRenderTarget();
      R.setRenderTarget(S.rt);
      R.render(S.s, S.c);
      R.setRenderTarget(prev);
      g.setDrawRange(start, count);
      if (!(await breathe())) return;
    }
  };

  // ---------------------------------------------------------------- кадр
  // Комнаты за закрытой дверью не скрывать: откосы проёма лежат в модели соседней комнаты, вместо них видно небо (проверено)

  /**
   * Кадр на компьютере: сначала только глубина стен и мебели (дёшево), потом закраска — видеокарта считает каждую точку
   * один раз, а не всё, что лежит друг за другом. Тяжёлые виды втрое быстрее (106 → 36 мс на встроенной видеокарте).
   * Картинка та же точка в точку: глубина первого прохода сдвинута чуть дальше настоящей — видимое она закрыть не может.
   * Телефону не нужно: его видеокарты отсекают закрытое сами, а геометрия прошла бы дважды.
   */
  pf.draw = (w, cam) => {
    const R = w.renderer;
    const P = w.__pre;
    if (!P?.on || cam !== w.camera || w.topK > 0 || w.film || R.getRenderTarget()) return R.render(w.scene, cam);
    P.root ??= w.scene.getObjectByName("max");
    if (!P.root) return R.render(w.scene, cam);
    w.scene.updateMatrixWorld();
    const sig = P.root.children.map((c) => c.id).join();
    if (sig !== P.sig) (P.sig = sig), P.map.clear(), P.s.clear();
    for (const p of P.s.children) p.visible = false;
    const mat = P.du?.uDoorB.value.some((v) => v.w > 0.001) ? P.cut : P.mat;
    // Только своя комната и крупные поверхности: они и закрывают остальное, а мелочь — сотни лишних вызовов
    const own = w.mx.cur()?.r.id;
    for (const c of P.root.children) if (c.name.startsWith(own)) c.traverseVisible((m) => {
      if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || (m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).radius < P.big) return;
      const x = m.material;
      if (Array.isArray(x) || x.transparent || x.alphaTest > 0 || x.alphaHash || x.polygonOffset || !x.depthWrite || !x.depthTest || !x.colorWrite || !x.visible) return;
      let p = P.map.get(m);
      if (!p) {
        p = new P.T.Mesh(m.geometry, mat[x.side]);
        p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false;
        p.matrixWorld = m.matrixWorld;
        P.map.set(m, p);
        P.s.add(p);
      }
      p.geometry = m.geometry;
      p.material = mat[x.side];
      p.layers.mask = m.layers.mask;
      p.frustumCulled = m.frustumCulled;
      p.visible = true;
    });
    R.render(P.s, cam);
    const { autoClearDepth } = R;
    const auto = w.scene.matrixWorldAutoUpdate;
    R.autoClearDepth = w.scene.matrixWorldAutoUpdate = false;
    try {
      R.render(w.scene, cam);
    } finally {
      R.autoClearDepth = autoClearDepth;
      w.scene.matrixWorldAutoUpdate = auto;
    }
  };
  const prepass = (w) => {
    const T = w.dev().THREE;
    const s = new T.Scene();
    s.matrixWorldAutoUpdate = false;
    const du = w.mx.du;
    const make = (cut) =>
      [T.FrontSide, T.BackSide, T.DoubleSide].map((side) => {
        const m = new T.MeshBasicMaterial({ side, colorWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
        if (!cut) return m;
        // Проёмы, которые движок вырезает в шейдере комнат (walkmax.ts, patchBasic), — здесь на 5 мм шире, чтобы не закрыть лишнего
        m.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, { uDoorA: du.uDoorA, uDoorB: du.uDoorB });
          sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPf;").replace("#include <project_vertex>", "#include <project_vertex>\nvPf = (modelMatrix * vec4(transformed, 1.0)).xyz;");
          sh.fragmentShader = sh.fragmentShader
            .replace("#include <common>", `#include <common>\nvarying vec3 vPf;\nuniform vec4 uDoorA[${du.uDoorA.value.length}];\nuniform vec4 uDoorB[${du.uDoorB.value.length}];`)
            .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
for (int i = 0; i < ${du.uDoorB.value.length}; i++) {
  vec4 A = uDoorA[i];
  vec4 B = uDoorB[i];
  vec2 d = vPf.xz - A.xy;
  if (B.w > 0.001 && abs(dot(d, A.zw)) < 0.165 && abs(d.x * A.w - d.y * A.z) < B.x + 0.005 && vPf.y > B.z + 0.007 && vPf.y < B.z + B.y + 0.005) discard;
}`);
        };
        m.customProgramCacheKey = () => "pf-cut";
        return m;
      });
    return { on: true, big: 0.8, T, s, du, mat: make(false), cut: make(true), map: new Map(), sig: "", root: null };
  };

  const LEVELS = [2, 1.75, 1.5, 1.25, 1, 0.85, 0.75];
  /** Во сколько раз кадр дешевле при меньшей чёткости (замер 25.12.2026: 36 мс при 2, 15 при 1). */
  const cost = (d) => 0.2 + 0.8 * (d / 2) ** 2;
  const state = (w) => (w.__q ??= { m: w.dpr, g: [], fast: 0, block: 0, was: null, off: 0, wait: 30000, sharp: false, timer: 0 });
  const setDpr = (w, d) => {
    if (w.dpr === d) return;
    w.dpr = d;
    w.renderer.setPixelRatio(d); // сам меняет размер холста; кадр рисуется сразу следом
  };
  /** Перед кадром: в движении — посильная чёткость, в покое — полная. */
  pf.pre = (w, busy) => {
    pf.w = w;
    const s = state(w);
    // Поворот взгляда мышью движок движением не считает — смотрим на саму камеру
    const at = `${w.x} ${w.z} ${w.yaw} ${w.pitch}`;
    const turned = s.at !== undefined && s.at !== at;
    s.at = at;
    if (busy || turned) {
      movedAt = now();
      clearTimeout(s.timer);
      s.timer = 0;
      s.sharp = false;
      if (!w.film) setDpr(w, Math.min(w.maxDpr, s.m));
    } else if (s.sharp || w.film) setDpr(w, w.maxDpr);
  };
  pf.rest = (w) => {
    const s = state(w);
    s.g.length = 0;
    s.fast = 0;
    if (w.dpr >= w.maxDpr || s.timer || s.sharp) return;
    s.timer = setTimeout(() => {
      s.timer = 0;
      s.sharp = true;
      w.touch();
    }, 260);
  };
  /**
   * Кадр в движении: четыре медленных подряд — сразу до посильной чёткости, долго быстрые — ступень вверх.
   * Помогло ли, судим по среднему за десять кадров: кадры идут шагами экрана (10–17 мс), по двум-трём легко ошибиться.
   * Не помогло (держит процессор, или телефон сам не даёт больше 30 кадров) — чёткость возвращается, следующая проба
   * через 30 с, потом реже. Верить времени процессора нельзя: когда видеокарта отстаёт, браузер ждёт её внутри команд рисования.
   */
  pf.q = (w, t, gap) => {
    const s = state(w);
    if (gap > 1500) return void (s.g.length = 0);
    // Телефон: зеркало через кадр, потом кубом — по-старому (первые ступени самого движка)
    if (w.h.touch && w.mirrors?.recent() && w.mirLevel === 0) w.quality(t, gap);
    if (t < s.off) return;
    s.g.push(gap);
    if (s.was) {
      if (t - s.was.t > 5000) return void ((s.was = null), (s.g.length = 0));
      if (s.g.length < 14) return; // первые четыре — ещё со старой чёткостью
      const avg = s.g.splice(0).slice(4).reduce((a, b) => a + b) / 10;
      const { avg: old, m } = s.was;
      s.was = null;
      if (avg > old * 0.93) {
        s.m = w.h.touch ? w.maxDpr : m;
        s.off = t + s.wait;
        s.wait = Math.min(240000, s.wait * 2);
        w.log.push(`чёткость ${s.m} (не помогло: ${Math.round(old)} → ${Math.round(avg)} мс)`);
      }
      pf.info.motion = s.m;
      return;
    }
    if (s.g.length < 4) return;
    const g = s.g.splice(0).sort((a, b) => a - b);
    const med = g[2];
    if (med > 23) {
      s.fast = 0;
      const low = med > 45 ? 0.75 : w.h.touch ? 0.85 : 1;
      const next = LEVELS.find((d) => d < s.m && d >= low && (med * cost(d)) / cost(s.m) <= 16) ?? LEVELS.filter((d) => d >= low).at(-1);
      if (next < s.m) {
        s.was = { avg: (g[0] + g[1] + g[2] + g[3]) / 4, t, m: s.m };
        s.block = t + 20000;
        s.m = next;
        w.log.push(`чёткость ${next} (${Math.round(med)} мс)`);
      }
    } else if (med < 18.5) {
      if (++s.fast >= 15 && t > s.block && s.m < w.maxDpr) {
        s.fast = 0;
        s.m = Math.min(w.maxDpr, LEVELS.filter((d) => d > s.m).at(-1) ?? w.maxDpr);
        w.log.push(`чёткость ${s.m} (вверх)`);
      }
    } else s.fast = 0;
    pf.info.motion = s.m;
  };
  /** Под экраном загрузки: сколько стоит кадр в полной чёткости → с какой начинать движение. */
  const calibrate = (w) => {
    try {
      const gl = w.renderer.getContext();
      const px = new Uint8Array(4);
      const one = () => {
        w.draw();
        // Время видеокарты: от конца подготовки кадра процессором
        const t = now();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return now() - t;
      };
      w.syncCam();
      one();
      let ms = one();
      // Быстрой видеокарте лишний проход ни к чему
      if (!w.h.touch && ms > 8) {
        w.__pre = prepass(w);
        one();
        ms = one();
      }
      const s = state(w);
      const floor = w.h.touch ? 0.85 : 1;
      s.m = Math.min(w.maxDpr, LEVELS.find((d) => d >= floor && (ms * cost(d)) / cost(w.maxDpr) <= 13) ?? floor);
      pf.info.gpu = Math.round(ms);
      pf.info.motion = s.m;
      w.log.push(`кадр ${Math.round(ms)} мс → в движении ${s.m}`);
    } catch {}
  };

  // ---------------------------------------------------------------- экран загрузки, панель, миниатюры
  pf.hold = (w, why) => {
    if (!w.__pfc) (w.__pfc = true), calibrate(w);
    if (entered) return false;
    if (!held) tell({ pf: "ready" });
    held = [w, why];
    pf.ready = true;
    return true;
  };
  pf.thumbs = (w) => {
    const set = CFG.thumbs?.[w.h.touch ? "phone" : "pc"];
    if (!set || w.dead) return false;
    if (!w.thumbs.size) {
      for (const [k, v] of Object.entries(set)) w.thumbs.set(k, v);
      w.renderRooms();
    }
    w.thumbsFull = 99;
    return true;
  };
  pf.layout = (bar) => {
    if (bar.__pfl) return;
    bar.__pfl = true;
    queueMicrotask(() => {
      bar.__pfl = false;
      bar.layout();
    });
  };
})();
