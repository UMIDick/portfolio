/**
 * Прогулка отдельной страницей: сколько видеокарта рисует один кадр и от чего это зависит.
 * BASE=http://127.0.0.1:3024 GPU=low LAPTOP=1 HEADLESS=1 node scripts/perf/walk-gpu.mjs
 * Время — от render() до чтения точки кадра (ждём видеокарту), медиана 5.
 */
import { launch, sleep, MOBILE } from "./driver.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3024";
const d = await launch({ cpu: 1 });
await d.navigate(BASE + (process.env.WALK ?? "/c/nurafshon-walk00/"));
const t0 = Date.now();
while (!(await d.evaluate(`(() => { const s = window.__su?.interior?.w3?.(); const h = window.__su?.interior?.w3health?.(); return h && h.rooms && h.rooms.every((r) => r.shown === "full" || ${MOBILE}) && !document.querySelector(".xo-load:not([hidden])") ? 1 : 0; })()`))) {
  if (Date.now() - t0 > 60000) throw new Error("не загрузилась: " + JSON.stringify(await d.evaluate(`JSON.stringify(window.__su?.interior?.w3health?.()?.rooms ?? Object.keys(window.__su?.interior ?? {}))`)));
  await sleep(300);
}
console.log("готово за", Date.now() - t0, "мс", await d.evaluate(`(() => { const D = __su.interior.w3dev(); const gl = D.renderer.getContext(); const e = gl.getExtension("WEBGL_debug_renderer_info"); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL) + " · clip_control " + !!gl.getExtension("EXT_clip_control") + " · буфер " + D.renderer.domElement.width + "×" + D.renderer.domElement.height + " · глубина " + gl.getParameter(gl.DEPTH_BITS) + " · сглаживание " + gl.getParameter(gl.SAMPLES); })()`));
await sleep(2500);
console.log(
  await d.evaluate(`(async () => {
    const D = __su.interior.w3dev(), R = D.renderer, gl = R.getContext(), px = new Uint8Array(4), out = [];
    const root = D.scene.getObjectByName("max");
    const one = () => { const t = performance.now(); R.render(D.scene, D.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    const med = async (n = 5) => { const a = []; one(); for (let i = 0; i < n; i++) { a.push(one()); await new Promise((r) => setTimeout(r, 4)); } return a.sort((x, y) => x - y)[n >> 1]; };
    const line = async (name) => { const t = await med(); out.push(name.padEnd(44) + t.toFixed(1).padStart(8) + " мс   вызовов " + R.info.render.calls + ", треугольников " + Math.round(R.info.render.triangles / 1000) + " тыс."); };
    const p0 = R.getPixelRatio();
    await line("как есть, чёткость " + p0);
    for (const p of [1.5, 1, 0.75]) { R.setPixelRatio(p); await line("чёткость " + p); }
    R.setPixelRatio(p0);
    const kids = [...root.children], vis = kids.map((k) => k.visible);
    for (const only of ["xol"]) { kids.forEach((k, i) => (k.visible = vis[i] && k.name.startsWith(only))); await line("только своя комната, " + p0); R.setPixelRatio(1); await line("только своя комната, 1"); R.setPixelRatio(p0); }
    kids.forEach((k, i) => (k.visible = vis[i]));
    return out.join("\\n") + "\\nдети: " + kids.map((k) => k.name + (k.visible ? "" : " (скрыта)")).join(", ");
  })()`),
);
await d.close();
