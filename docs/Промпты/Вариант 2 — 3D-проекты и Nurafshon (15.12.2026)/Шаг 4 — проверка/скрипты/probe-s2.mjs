import { launch, sleep } from "file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs";
const VW = Number(process.env.VW ?? 1280), VH = Number(process.env.VH ?? 548);
const d = await launch({ port: 9337 });
await d.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: 1, mobile: false });
for (const slug of (process.argv[2] ?? "nurafshon").split(",")) {
  await d.navigate(`http://localhost:3001/projects/${slug}`);
  await sleep(3000);
  console.log(slug, await d.evaluate(`(() => {
    const s = document.getElementById("overview"); const top = s.getBoundingClientRect().top; const out = [];
    s.querySelectorAll("*").forEach((el) => { const cs = getComputedStyle(el); if (cs.position === "fixed" || cs.display === "none" || cs.visibility === "hidden") return;
      const b = el.getBoundingClientRect(); if (!b.width || !b.height) return;
      if (b.bottom - top > ${VH} + 1) out.push(el.tagName + "." + el.className.toString().slice(-40) + " " + Math.round(b.top - top) + ".." + Math.round(b.bottom - top)); });
    return out.slice(0, 8).join(" | ");
  })()`));
}
d.close(); process.exit(0);
