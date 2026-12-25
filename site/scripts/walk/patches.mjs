/**
 * Правки собранного движка прогулки для сайта: короткие вызовы `__pf.*` (вся логика — в tune.js рядом).
 * Имена переменных в сборке меняются, имена полей и методов — нет: правила ищут по ним, V — любое короткое имя.
 * Правило, которое нашлось не ровно `count` раз, — ошибка: XONADON изменился, правило надо обновить
 * (или убрать, если правку сделали в самом XONADON — см. «Для XONADON.md» в папке эстафеты).
 */
const V = "([A-Za-z_$][\\w$]*)";
const re = (s) => new RegExp(s.replaceAll("§", V), "g");

export const PATCHES = [
  // ---------------------------------------------------------------- walk3d-*.js
  {
    name: "глубина: обычная вместо логарифмической (ранняя отсечка закрытых точек)",
    file: /^walk3d-.*\.js$/,
    find: re("new §\\(\\{antialias:(![A-Za-z_$][\\w$]*),powerPreference:`high-performance`,logarithmicDepthBuffer:!!§\\.max\\}\\)"),
    to: "__pf.gl(pfl=>new $1({antialias:$2,powerPreference:`high-performance`,logarithmicDepthBuffer:pfl}),!!$3.max)",
  },
  {
    name: "кадр: сначала глубина, потом закраска только видимого",
    file: /^walk3d-.*\.js$/,
    find: re(",this\\.renderer\\.render\\(this\\.scene,§\\)\\}mirrorPerson="),
    to: ",__pf.draw(this,$1)}mirrorPerson=",
  },
  {
    name: "чёткость: выбрать до отрисовки кадра",
    file: /^walk3d-.*\.js$/,
    find: re("if\\(§\\|\\|this\\.dirty\\)\\{this\\.dirty=!1;try\\{"),
    to: "if($1||this.dirty){this.dirty=!1;try{__pf.pre(this,$1);",
  },
  {
    name: "чёткость: своя подстройка (видит и кадры дольше 250 мс)",
    file: /^walk3d-.*\.js$/,
    find: re("§&&§>0&&\\2<250&&this\\.quality\\(§,\\2\\)"),
    to: "$1&&$2>0&&__pf.q(this,$3,$2)",
  },
  {
    name: "чёткость: полная, когда всё остановилось",
    file: /^walk3d-.*\.js$/,
    find: re("§\\|\\|\\(this\\.last=0\\)\\}fault\\("),
    to: "$1||(this.last=0,__pf.rest(this))}fault(",
  },
  { name: "миниатюры комнат — готовые", file: /^walk3d-.*\.js$/, find: /async makeThumbs\(\)\{/g, to: "async makeThumbs(){if(__pf.thumbs(this))return;" },
  {
    name: "экран загрузки не уходит, пока посетитель не вошёл",
    file: /^walk3d-.*\.js$/,
    find: re("ldReveal\\(§\\)\\{if\\(this\\.revealed\\|\\|this\\.dead\\)return;"),
    to: "ldReveal($1){if(this.revealed||this.dead||__pf.hold(this,$1))return;",
  },
  {
    name: "файлы комнат: заранее начатые и с паузой",
    file: /^walk3d-.*\.js$/,
    find: re("let §=await fetch\\(§,\\{signal:§\\}\\);if\\(!\\1\\.ok\\|\\|\\(\\1\\.headers\\.get\\(`content-type`\\)"),
    to: "let $1=await __pf.fetch($2,{signal:$3});if(!$1.ok||($1.headers.get(`content-type`)",
  },
  {
    name: "файлы комнат: чтение с паузой",
    file: /^walk3d-.*\.js$/,
    find: re("await §\\.read\\(\\);if\\(§\\)break;"),
    to: "await __pf.read($1);if($2)break;",
  },
  { name: "комната уходит в видеопамять по частям", file: /^walk3d-.*\.js$/, find: re("compile:§=>this\\.compileQuiet\\(\\1\\),mirrors:"), to: "compile:$1=>__pf.warm(this,$1),mirrors:" },
  // ---------------------------------------------------------------- walkmax-*.js (сцена комнат)
  { name: "карта света: раскодировать вне главного потока", file: /^walkmax-.*\.js$/, find: re("await §\\.loadAsync\\(this\\.o\\.base\\+§\\+this\\.o\\.v\\)"), to: "await __pf.tex($1,this.o.base+$2+this.o.v)" },
  { name: "карта света: средняя яркость посчитана заранее", file: /^walkmax-.*\.js$/, count: 2, find: re("\\.scale\\*§\\(§\\.(day|eve)\\)"), to: ".scale*__pf.mean($2.$3,$1)" },
  { name: "карта света: не заливать второй раз ту же картинку", file: /^walkmax-.*\.js$/, find: re("\\.channel=§,§\\.needsUpdate=!0,"), to: ".channel=$1,__pf.mark($2)," },
  {
    name: "вечер: та же картинка, что днём, — не качать",
    file: /^walkmax-.*\.js$/,
    find: re("\\(§\\.eve=await this\\.mapTex\\("),
    to: "($1.eve=__pf.sameEve($1)??await this.mapTex(",
  },
  { name: "нормали: в фоновых потоках", file: /^walkmax-.*\.js$/, find: re("async normalsOf\\(§,§\\)\\{"), to: "async normalsOf($1,$2){await __pf.ahead($1);" },
  {
    name: "нормали: взять готовые",
    file: /^walkmax-.*\.js$/,
    find: re("new §\\(§\\(§\\.attributes\\.position\\.array\\),3\\)"),
    to: (m, attr, fn, geo, src) => {
      const s = re("for\\(let\\{m:§,fluted:§\\}of ").exec(src);
      if (!s) throw new Error("не нашёлся цикл normalsOf");
      return `new ${attr}(__pf.normals(${s[1]}.geometry,${geo}.attributes.position.array,${fn}),3)`;
    },
  },
  {
    name: "очередь комнат: своя сразу, остальные — когда можно",
    file: /^walkmax-.*\.js$/,
    find: re("for\\(let §=this\\.next\\(\\);\\1&&!this\\.dead;\\1=this\\.next\\(\\)\\)\\{try\\{"),
    to: "for(let $1=this.next();$1&&!this.dead;$1=this.next()){if(await __pf.gate(this,$1))continue;try{",
  },
  {
    name: "лёгкая копия своей комнаты — только телефону (на ПК полная не выгружается)",
    file: /^walkmax-.*\.js$/,
    find: re("if\\(!§\\.lo&&\\1\\.full&&\\1\\.r\\.glb\\.lo\\)"),
    to: "if(this.o.phone&&!$1.lo&&$1.full&&$1.r.glb.lo)",
  },
  // ---------------------------------------------------------------- phone-*.js (экран загрузки, собранный движком)
  { name: "экран загрузки: логотип одной картинкой", file: /^phone-.*\.js$/, find: re("\\$\\{§\\(`xh-lm-loop`\\)\\}\\$\\{§\\.word\\}"), to: "${__pf.logo}${$2.word}" },
  // ---------------------------------------------------------------- ui-*.js (панель)
  {
    name: "панель: раскладка один раз, а не после каждой кнопки",
    file: /^ui-.*\.js$/,
    find: re("(this\\.car\\.insertBefore\\(§,this\\.car\\.children\\[§\\]\\?\\?null\\)\\}\\)),this\\.layout\\(\\)\\}layout\\(\\)\\{"),
    to: "$1,__pf.layout(this)}layout(){",
  },
];

/** Применить правила к файлам { имя: текст }; возвращает имена изменённых. */
export function applyPatches(files) {
  const changed = new Set();
  const bad = [];
  for (const p of PATCHES) {
    let n = 0;
    for (const [name, text] of Object.entries(files)) {
      if (!p.file.test(name)) continue;
      const next = text.replace(p.find, (...a) => {
        n++;
        const groups = a.slice(1, a.findIndex((x, i) => i > 0 && typeof x === "number"));
        if (typeof p.to === "function") return p.to(a[0], ...groups, text);
        return p.to.replace(/\$(\d)/g, (_, i) => groups[i - 1]);
      });
      if (next !== text) (files[name] = next), changed.add(name);
    }
    if (n !== (p.count ?? 1)) bad.push(`${p.name}: найдено ${n}, нужно ${p.count ?? 1}`);
  }
  if (bad.length) throw new Error("XONADON изменился, правила надо обновить (scripts/walk/patches.mjs):\n  " + bad.join("\n  "));
  return changed;
}
