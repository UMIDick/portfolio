/**
 * Тихая подготовка прогулки: сколько ждать на кнопке «Войти», пока первая комната готова (без счётчика кадров — он отнимал бы
 * у страницы простой); потом вход, N раз «войти — выйти» и память всех процессов браузера.
 * BASE=… LAPTOP=1|MOBILE=1 HEADLESS=1 [N=5] node scripts/perf/walk-warm.mjs
 */
import { execFileSync } from "node:child_process";
import { launch, sleep, MOBILE } from "./driver.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3029";
const N = Number(process.env.N ?? 5);
const d = await launch({ cpu: Number(process.env.CPU ?? (MOBILE ? 4 : 1)) });
const prof = "chrome-profile" + (process.env.PROFILE ? "-" + process.env.PROFILE : "");
const mem = () => {
  const ps = `$p=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|?{$_.CommandLine -like '*${prof}*'}; $r=($p|?{$_.CommandLine -match '--type=renderer'}|measure PrivatePageCount -Sum).Sum; $g=($p|?{$_.CommandLine -match '--type=gpu-process'}|measure PrivatePageCount -Sum).Sum; "$([math]::Round($r/1MB)) $([math]::Round($g/1MB)) $(@($p|?{$_.CommandLine -match '--type=renderer'}).Count)"`;
  const [r, g, n] = execFileSync("powershell", ["-NoProfile", "-Command", ps]).toString().trim().split(" ");
  return `страницы ${r} МБ (${n} проц.), видеокарта ${g} МБ`;
};
const press = async (sel) => { const r = await d.rect(sel); await (MOBILE ? d.tap(r.x, r.y) : d.click(r.x, r.y)); };
const cover = 'button[class*="WalkCover"]';
const visible = `(() => { const l = [...document.querySelectorAll(".xo-load")].filter((e) => { const s = getComputedStyle(e); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0.05; }); return document.querySelector("canvas") && !l.length ? 1 : 0; })()`;
await d.navigate(BASE + "/projects/nurafshon");
await sleep(4500);
console.log("страница проекта:", mem());
await d.evaluate(`document.documentElement.style.scrollBehavior = "auto", document.querySelector('${cover}').scrollIntoView({ block: "center" }), 1`);
if (!process.env.NOWARM) {
  const t0 = Date.now();
  let r = 0;
  while (!(r = await d.inside("window.__pf?.ready ? 1 : 0")) && Date.now() - t0 < (MOBILE ? 6000 : 20000)) await sleep(100);
  console.log(r ? `готова заранее через ${Date.now() - t0} мс; ${mem()}` : `заранее не запускалась (${Date.now() - t0} мс); ${mem()}`);
}
for (let i = 1; i <= N; i++) {
  const t = Date.now();
  await press(cover);
  while (!(await d.inside(visible))) { if (Date.now() - t > 40000) throw new Error("не открылась"); await sleep(16); }
  const open = Date.now() - t;
  await sleep(i === 1 ? 5000 : 2500);
  const inMem = i === 1 || i === N ? mem() : "";
  const x = await d.evaluate(`JSON.stringify((() => { const r = document.querySelector('dialog[open] button[class*="close"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })())`).then(JSON.parse);
  await (MOBILE ? d.tap(x.x, x.y) : d.click(x.x, x.y));
  await sleep(1800);
  console.log(`вход ${i}: ${open} мс${inMem ? "; внутри: " + inMem : ""}; после выхода: ${mem()}; осталось окон прогулки: ${await d.evaluate('document.querySelectorAll("iframe").length')}`);
}
await sleep(3000);
console.log("в конце:", mem(), "· JS страницы", Math.round((await d.evaluate("performance.memory.usedJSHeapSize")) / 2 ** 20), "МБ");
await d.close();
