/**
 * Прогулка изнутри, когда всё уже загружено: повороты взгляда, шаг вперёд, проход через дверь ногами, смена комнат кнопками.
 * Отдельной страницей (не внутри сайта), около 45 с. Кадры — rAF; «покой» — чёткость, до которой доходит остановленный кадр.
 * BASE=… WALK=… LAPTOP=1|MOBILE=1 HEADLESS=1 GPU=low node scripts/perf/walk-inside.mjs [параметры адреса]
 */
import { writeFileSync } from "node:fs";
import { launch, sleep, MOBILE, W, H, MW, MH, out } from "./driver.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3024";
const WALK = process.env.WALK ?? "/c/nurafshon-walk00/";
const d = await launch();
const [vw, vh] = MOBILE ? [MW, MH] : [W, H];
await d.navigate(`${BASE}${WALK}?w3hour=12${process.argv[2] ? "&" + process.argv[2] : ""}`);
const t0 = Date.now();
while (!(await d.evaluate(`(() => { const h = window.__su?.interior?.w3health?.(); return h?.rooms?.length && h.rooms.every((r) => ${MOBILE ? "r.shown" : 'r.shown === "full"'}) && !document.querySelector(".xo-load:not([hidden])") ? 1 : 0; })()`))) {
  if (Date.now() - t0 > 60000) throw new Error("прогулка не загрузилась");
  await sleep(200);
}
await sleep(3000);
const res = [];
const step = async (name, act, tail = 200) => {
  await d.evaluate(`window.__f = []; window.__on = true; (function l(p) { requestAnimationFrame((t) => { if (p) __f.push(t - p); if (window.__on) l(t); }); })(0); 1`);
  await act();
  await sleep(tail);
  const f = JSON.parse(await d.evaluate("window.__on = false, JSON.stringify(__f)")).slice(2);
  const total = f.reduce((a, b) => a + b, 0);
  const s = [...f].sort((a, b) => a - b);
  const r = { name, fps: Math.round((1000 * f.length) / total), p95: Math.round(s[Math.floor(s.length * 0.95)]), over33: f.filter((v) => v > 33).length, over50: f.filter((v) => v > 50).length, worst: s.slice(-4).reverse().map(Math.round) };
  res.push(r);
  console.log(`${name.padEnd(30)} ${String(r.fps).padStart(4)} к/с  95% кадров ≤ ${String(r.p95).padStart(3)} мс  >33: ${String(r.over33).padStart(3)}  >50: ${String(r.over50).padStart(3)}  худшие ${r.worst.join(" ")}`);
};
const drag = async (dx, dy, n = 40) => {
  if (MOBILE) return d.swipe(vw * (dx < 0 ? 0.8 : 0.2), vh * 0.4, dx, dy, { steps: n });
  const x = vw / 2 - dx / 2, y = vh / 2 - dy / 2;
  await d.mouse("mousePressed", x, y, { button: "left", clickCount: 1 });
  for (let i = 1; i <= n; i++) await d.mouse("mouseMoved", x + (dx * i) / n, y + (dy * i) / n, { button: "left", buttons: 1 }), await sleep(14);
  await d.mouse("mouseReleased", x + dx, y + dy, { button: "left", clickCount: 1 });
};
const zones = JSON.parse(await d.evaluate(`fetch("${WALK}walk/rooms.json").then((r) => r.json()).then((w) => JSON.stringify((w.zones ?? w.walk?.zones ?? []).filter((z) => z.entry).map((z) => ({ id: z.id ?? z.key, x: z.entry.at[0], z: z.entry.at[1] }))))`));
const go = (id) => d.evaluate(`__su.interior.w3zone(${JSON.stringify(id)}), 1`);
const keys = async (code, key, vk, ms) => {
  await d.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk });
  await sleep(ms);
  await d.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
};
await step("повороты взгляда", async () => { for (const k of [-0.6, 0.6, -0.5, 0.5]) await drag(vw * k, vh * 0.05); });
await step("шаг вперёд и назад", async () => { await keys("KeyW", "w", 87, 1500); await keys("KeyS", "s", 83, 1500); });
// Кнопками по всем комнатам и обратно
await step("смена комнат кнопками", async () => { for (const z of [...zones.slice(1), zones[0]]) await go(z.id), await sleep(1500); }, 800);
await step("поворот в детской", async () => { await go(zones.at(-2).id); await sleep(1300); for (const k of [-0.6, 0.6]) await drag(vw * k, 0); });
await go(zones[0].id);
await sleep(1500);
const still = JSON.parse(await d.evaluate(`JSON.stringify({ px: __su.interior.w3dev().renderer.getPixelRatio(), css: devicePixelRatio, w: __su.interior.w3dev().renderer.domElement.width, log: (__su.interior.w3().log ?? []).filter((l) => /чёткость|кадр|quality|dpr/i.test(l)), info: window.__pf?.info })`));
console.log("в покое:", JSON.stringify(still));
writeFileSync(process.env.JSON ?? out("walk-inside.json"), JSON.stringify({ steps: res, still }, null, 1));
await d.close();
