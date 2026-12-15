// Размеры блоков первого экрана страницы проекта в заданном окне. node probe-hero.mjs <slug,...>
import { launch, sleep } from "file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs";
const BASE = process.env.BASE ?? "http://localhost:3001";
const VW = Number(process.env.VW ?? 1280), VH = Number(process.env.VH ?? 548);
const d = await launch({ port: 9337 });
await d.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: 1, mobile: false });
for (const slug of (process.argv[2] ?? "nurafshon").split(",")) {
  await d.navigate(`${BASE}/projects/${slug}`);
  await sleep(3500);
  console.log(slug, VW + "x" + VH, await d.evaluate(`(() => {
    const q = (s) => document.querySelector(s); const r = (el) => el ? Math.round(el.getBoundingClientRect().top) + ".." + Math.round(el.getBoundingClientRect().bottom) : "-";
    const scr = q('[data-screen]');
    return JSON.stringify({ screen: r(scr), hero: r(q('[class*="hero"]')), kicker: r(q('.kicker')), h1: r(q('h1')), lead: r(q('p.lead')),
      leadLH: getComputedStyle(q('p.lead')).lineHeight, meta: r(q('dl')), panel: r(q('[data-sheets-panel]')), track: r(q('[data-sheets-panel] ul, [data-sheets-panel] ol')),
      pad: getComputedStyle(scr).paddingBottom, slideW: Math.round(document.querySelector('[data-sheets-panel] li')?.getBoundingClientRect().width), liBottom: Math.round(Math.max(...[...document.querySelectorAll('[data-sheets-panel] li')].map((l) => l.getBoundingClientRect().bottom))), panelR: Math.round(q('[data-sheets-panel]').getBoundingClientRect().right), ctaL: Math.round([...document.querySelectorAll('a[class*="cta"]')].find((a) => getComputedStyle(a).position === 'fixed')?.getBoundingClientRect().left) });
  })()`));
}
d.close();
process.exit(0);
