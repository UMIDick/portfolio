process.env.MOBILE ??= "1"; process.env.CPU = "1"; process.env.DPR = "1";
const { launch, sleep } = await import("file:///C:/Claude/portfolio/site/scripts/perf/driver.mjs"); const { writeFileSync } = await import("node:fs");
const d = await launch(); await d.navigate(process.env.BASE + "/"); await sleep(4000);
await d.evaluate(`(()=>{const s=document.createElement("style");s.textContent="body>*{visibility:hidden!important}";document.head.append(s);return 1})()`);
for (let i = 0; i < 9; i++) { await d.evaluate(`document.getAnimations().filter(a=>a.effect.pseudoElement&&a.effect.target===document.body).forEach((a,k)=>{a.pause();a.currentTime=${i}*(k?34000:26000)/8}),1`); await sleep(250);
  const { data } = await d.send("Page.captureScreenshot", { format: "png" }); writeFileSync(`C:/Claude/tmp/pf-smooth/s4/glow-${i}.png`, Buffer.from(data, "base64")); }
await d.close();
