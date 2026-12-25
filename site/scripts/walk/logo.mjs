/**
 * Логотип экрана загрузки прогулки — одной картинкой. Анимация та же, что в XONADON (пол поднимается и опускается,
 * 3,6 с, те же паузы — слово владельца), но в самом XONADON это пять слоёв: маска едет вверх, рисунок внутри неё —
 * навстречу вниз. Пока телефон занят загрузкой, слои показываются из разных кадров, и рисунок вылезает из маски
 * (владелец увидел это на настоящем телефоне 25.12.2026). Здесь кадры посчитаны заранее: расходиться нечему.
 *  - logoMarkup — разметка: неподвижный знак в той же позе (виден, пока картинка едет, и при «меньше движения») + картинка;
 *  - renderLogo — кадры из путей XONADON → анимированный WebP без потерь, 60 кадров/с, паузы — одним кадром.
 * Зовёт copy-walk.mjs (кадры считаются при каждой копии, 2–3 с); знак или его движение в XONADON изменились — скрипт
 * останавливается и говорит об этом.
 */
import sharp from "sharp";

/** Знак в координатах XONADON; на экране 112 × 129,4 точки, в картинке — втрое плотнее. */
const VW = 380.8, VH = 440, SCALE = 336 / VW;
/** Картинка — 114 × 130 точек экрана ровно: при дробном размере браузер пересчитывал бы её, и края мылились. Знак — в середине. */
const CW = 114, CH = 130, W = CW * 3, H = CH * 3, PX = (W - VW * SCALE) / 2, PY = (H - VH * SCALE) / 2;
const MS = 3600;
/** Движение: доли цикла → значение; между ними — кривая cubic-bezier(.65, 0, .35, 1), как в CSS XONADON. */
const UP = [[0, 0], [0.14, 0], [0.46, 1], [0.64, 1], [0.96, 0], [1, 0]];
const WALLS = [[0, 1], [0.36, 1], [0.46, 0], [0.64, 0], [0.7, 1], [1, 1]];
const LOWER = [[0, 0], [0.14, 0], [0.2, 1], [0.9, 1], [0.96, 0], [1, 0]];
/** Эти правила XONADON повторены выше: поменялись — поправить и здесь. */
const RULES = [
  "@keyframes xh-lm-up{0%,14%{transform:translate(0,0)}46%,64%{transform:translateY(-50%)}96%,to{transform:translate(0,0)}}",
  "@keyframes xh-lm-wo{0%,36%{opacity:1}46%,64%{opacity:0}70%,to{opacity:1}}",
  "@keyframes xh-lm-lo{0%,14%{opacity:0}20%,90%{opacity:1}96%,to{opacity:0}}",
  "polygon(0 -60%,100% -60%,100% 76.5%,50% 51.5%,0 76.5%)",
  "polygon(0 73.5%,50% 98.5%,100% 73.5%,100% 160%,0 160%)",
  "--lm-e:cubic-bezier(.65, 0, .35, 1)",
  "animation-duration:calc(3.6s * var(--anim-k,1))",
];
const COLORS = { d: "#4a413a", t: "#8f8373", s: "#c99d6a" };

const ease = (x) => {
  if (x <= 0 || x >= 1) return Math.min(1, Math.max(0, x));
  const at = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 40; i++) at((lo + hi) / 2, 0.65, 0.35) < x ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
  return at(lo, 0, 1);
};
const value = (track, k) => {
  const i = Math.max(1, track.findIndex(([at]) => at >= k));
  const [[a, va], [b, vb]] = [track[i - 1], track[i]];
  return va + (vb - va) * ease((k - a) / (b - a));
};

const MARK = /<span class="xh-lm xh-lm-loop"[^>]*>(?:(?!<\/span><\/span>)[\s\S])*<\/span><\/span>/;
/** Знак XONADON на странице прогулки: сама разметка и пять путей. css — все стили: проверить, что движение прежнее. */
export function readLogo(page, css) {
  const html = page.match(MARK)?.[0];
  const d = html && [...html.matchAll(/<path class="xh-lm-([dts])" d="([^"]+)"/g)].map(([, c, path]) => [c, path]);
  if (!html || d.map(([c]) => c).join("") !== "dtdts" || !html.includes(`viewBox="0 0 ${VW} ${VH.toFixed(1)}"`)) throw new Error("XONADON изменился: логотип загрузки другой (scripts/walk/logo.mjs)");
  const lost = RULES.filter((r) => !css.includes(r));
  if (lost.length) throw new Error("XONADON изменился: логотип движется иначе (scripts/walk/logo.mjs):\n  " + lost.join("\n  "));
  return { html, d };
}

const paths = (list) => list.map(([c, d]) => `<path fill="${COLORS[c]}" d="${d}"/>`).join("");

/** Кадр в момент k (доля цикла): маска и пол подняты на p, рисунок стен стоит на месте. */
const frame = ({ d }, k) => {
  const y = -0.5 * VH * value(UP, k);
  const poly = (pts) => pts.map(([a, b]) => `${a * VW},${b * VH + y}`).join(" ");
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
<clipPath id="a"><polygon points="${poly([[0, -0.6], [1, -0.6], [1, 0.765], [0.5, 0.515], [0, 0.765]])}"/></clipPath>
<clipPath id="b"><polygon points="${poly([[0, 0.735], [0.5, 0.985], [1, 0.735], [1, 1.6], [0, 1.6]])}"/></clipPath></defs>
<g transform="translate(${PX} ${PY}) scale(${SCALE})">
<g clip-path="url(#a)" opacity="${value(WALLS, k).toFixed(4)}">${paths(d.slice(0, 2))}</g>
<g clip-path="url(#b)" opacity="${value(LOWER, k).toFixed(4)}">${paths(d.slice(2, 4))}</g>
<g transform="translate(0 ${y})">${paths(d.slice(4))}</g></g></svg>`);
};

/**
 * Сглаженный край — в меньшем числе оттенков (шаг 12, прозрачность — 16 ступеней): глазом не видно, а файл вдвое легче
 * (337 КБ вместо 751). Ровные поля — точка, как все её соседи, — не трогаем: проявление стен остаётся плавным.
 */
const RGB = Object.values(COLORS).map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
const lighten = (px) => {
  const out = Buffer.from(px), row = W * 4, step = 12;
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i += 4) {
      const v = px.readUInt32LE(i);
      const flat = (j, inside) => !inside || px.readUInt32LE(j) === v;
      if (flat(i - 4, x > 0) && flat(i + 4, x < W - 1) && flat(i - row, y > 0) && flat(i + row, y < H - 1)) continue;
      const a = Math.round(px[i + 3] / 17) * 17;
      const near = RGB.find((c) => c.every((n, k) => Math.abs(n - px[i + k]) <= step));
      for (let k = 0; k < 3; k++) out[i + k] = !a ? 0 : near ? near[k] : Math.min(255, Math.round(px[i + k] / step) * step);
      out[i + 3] = a;
    }
  return out;
};
/** Сколько точек двух кадров различаются на глаз. */
const moved = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i + 3] - b[i + 3]) > 24 || (a[i + 3] && b[i + 3] && Math.abs(a[i] - b[i]) > 24)) n++;
  return n;
};

/** Анимированный WebP: движение — 60 кадров/с, паузы и неразличимые соседние кадры — одним кадром. */
export async function renderLogo(logo, fps = 60) {
  const n = Math.round((MS / 1000) * fps);
  const raw = [], delay = [];
  let last = null;
  for (let i = 0; i < n; i++) {
    const ms = Math.round(((i + 1) * MS) / n) - Math.round((i * MS) / n);
    const px = await sharp(frame(logo, i / n)).ensureAlpha().raw().toBuffer();
    // Паузы — ровно одинаковые кадры; в самом начале и конце хода сдвиг меньше четверти точки экрана — тоже один кадр
    if (last && (last.equals(px) || (delay.at(-1) < 60 && moved(last, px) < 250))) delay[delay.length - 1] += ms;
    else raw.push(lighten(px)), delay.push(ms), (last = px);
  }
  return sharp(Buffer.concat(raw), { raw: { width: W, height: H * raw.length, channels: 4, pageHeight: H }, limitInputPixels: false })
    .webp({ lossless: true, effort: 6, minSize: true, loop: 0, delay })
    .toBuffer();
}
/** Кадр отдельно — для сверки с XONADON (perf/logo-check.mjs). */
export const logoFrame = (logo, k) => sharp(frame(logo, k)).ensureAlpha();

/** Место картинки — чтобы знак в ней лёг ровно на место неподвижного (112 точек шириной — .xo-load .xh-lm-loop). */
export const LOGO_CSS = `.pf-lm>svg,.pf-lm img{position:absolute;display:block}
.pf-lm>svg{inset:0;width:100%;height:100%}
.pf-lm img{left:${-PX / 3}px;top:${(-PY / 3).toFixed(4)}px;width:${CW}px;height:${CH}px;max-width:none;visibility:hidden}
.pf-lm.pf-on>svg{visibility:hidden}
.pf-lm.pf-on img{visibility:visible}
html.pf-wait .pf-lm img{visibility:hidden}`;

/**
 * Разметка вместо знака XONADON. Подмена неподвижного знака картинкой — одной сменой класса и только когда она готова;
 * при «меньше движения» вместо неё грузится пустая точка 1×1, и знак остаётся стоять. Не загрузилась — тоже стоит.
 */
export const logoMarkup = (logo, src) =>
  `<span class="xh-lm xh-lm-loop pf-lm" aria-hidden="true"><svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="none" focusable="false">${paths([logo.d[0], logo.d[1], logo.d[4]])}</svg>` +
  `<picture><source media="(prefers-reduced-motion: reduce)" srcset="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="><img alt="" fetchpriority="high" src="${src}" onload="this.naturalWidth>9&&this.decode().then(()=>this.closest('.pf-lm').classList.add('pf-on'),()=>{})"></picture></span>`;
