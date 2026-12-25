/**
 * Снимки прогулки с одних и тех же точек — сверка «до / после» (вид меняться не должен).
 * BASE=… LAPTOP=1 HEADLESS=1 node scripts/perf/walk-shots.mjs <папка> [доп. параметры адреса]
 * Все комнаты, из каждой 4 стороны, день (HOURS=12) и вечер (HOURS=12,20.5), кадр — прямо с холста, без панелей.
 * DRIFT=1 — ещё по 12 шагов на 1,5 см вдоль взгляда: ловит мерцание близких поверхностей.
 * Сравнить: python scripts/perf/walk-diff.py <папка до> <папка после>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { launch, sleep, MOBILE } from "./driver.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3024";
const WALK = process.env.WALK ?? "/c/nurafshon-walk00/";
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const d = await launch({ cpu: 1 });
for (const hour of (process.env.HOURS ?? "12").split(",")) {
  await d.navigate(`${BASE}${WALK}?w3hour=${hour}${process.argv[3] ? "&" + process.argv[3] : ""}`);
  const t0 = Date.now();
  // Телефон держит полными не все комнаты — ждём, пока очередь загрузки кончится
  while (!(await d.evaluate(`(() => { const h = window.__su?.interior?.w3health?.(); return h?.rooms?.length && h.rooms.every((r) => ${MOBILE ? "r.shown" : 'r.shown === "full"'}) && !document.querySelector(".xo-load:not([hidden])") ? 1 : 0; })()`))) {
    if (Date.now() - t0 > 60000) throw new Error("прогулка не загрузилась");
    await sleep(250);
  }
  await sleep(MOBILE ? 6000 : 2500);
  const zones = JSON.parse(await d.evaluate(`fetch("${WALK}walk/rooms.json").then((r) => r.json()).then((w) => JSON.stringify((w.zones ?? w.walk?.zones ?? []).filter((z) => z.entry).map((z) => ({ k: z.key, x: z.entry.at[0], z: z.entry.at[1], yaw: z.entry.yaw }))))`));
  const shot = async (name, p) => {
    const url = await d.evaluate(`new Promise((ok) => { const I = __su.interior, c = I.w3dev().renderer.domElement; I.w3set(${JSON.stringify(p)});
      const go = (n) => requestAnimationFrame(() => { if (n) return I.w3set(${JSON.stringify(p)}), go(n - 1); const w = window.__pf?.w; if (w && w.dpr < w.maxDpr) return setTimeout(() => go(0), 60); if (w) w.syncCam(), w.draw(); ok(c.toDataURL("image/png")); }); go(${process.env.SETTLE ?? 3}); })`);
    writeFileSync(path.join(out, name + ".png"), Buffer.from(url.split(",")[1], "base64"));
  };
  let n = 0;
  for (const [i, z] of zones.entries())
    for (let q = 0; q < 4; q++) {
      // Телефон держит полной только свою комнату: вошли — дать ей догрузиться
      if (MOBILE && !q) await d.evaluate(`__su.interior.w3set(${JSON.stringify({ x: z.x, z: z.z, yaw: z.yaw })}), 1`), await sleep(3500);
      await shot(`${hour}-${i + 1}-${q}`, { x: z.x, z: z.z, yaw: z.yaw + (q * Math.PI) / 2, pitch: q % 2 ? -0.25 : -0.05 }), n++;
    }
  if (process.env.DRIFT)
    for (const [i, z] of zones.entries())
      for (let q = 0; q < 12; q++) await shot(`${hour}-${i + 1}-s${String(q).padStart(2, "0")}`, { x: z.x - Math.sin(z.yaw) * 0.015 * q, z: z.z - Math.cos(z.yaw) * 0.015 * q, yaw: z.yaw, pitch: -0.05 }), n++;
  console.log(`час ${hour}: ${zones.length} точек, ${n} снимков`, zones.map((z) => z.k).join(" "));
}
await d.close();
