// Снимок экрана проектов после каскада. node flat-shot.mjs <out.png> (VW, VH, DPR, FLAT)
import { writeFileSync } from "node:fs";
import { launch, sleep } from "file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs";
const VW = Number(process.env.VW ?? 1920), VH = Number(process.env.VH ?? 1080), DPR = Number(process.env.DPR ?? 1);
const d = await launch({ port: 9338 });
await d.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DPR, mobile: false });
await d.navigate("http://localhost:3001/" + (process.env.FLAT ? "?flat" : ""));
await sleep(3200);
await d.wheel(VW / 2, VH / 2, 120); await sleep(1600);
await d.wheel(VW / 2, VH / 2, 120); await sleep(9000);
const { data } = await d.send("Page.captureScreenshot", { format: "png" });
writeFileSync(process.argv[2], Buffer.from(data, "base64"));
console.log("ok", process.argv[2]);
d.close(); process.exit(0);
