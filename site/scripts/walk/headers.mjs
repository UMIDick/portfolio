/**
 * Заголовки для копии прогулки — одни и те же для статического сайта (_headers, build-static.mjs) и сервера (next.config.ts).
 *
 * Document-Isolation-Policy даёт странице прогулки свой процесс: у Chrome и Edge (с 137-й версии) сайт не замирает, пока
 * она грузится. Без него прогулка внутри сайта работает в том же потоке, что и страница (так и в остальных браузерах).
 * Сама страница прогулки — без долгого кэша: если заголовок придётся менять, старый не застрянет у посетителей на год.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function walkHeaders(root) {
  const file = path.join(root, "c", "walk.json");
  if (!existsSync(file)) return [];
  const own = ["Document-Isolation-Policy", "isolate-and-credentialless"];
  const year = ["Cache-Control", "public, max-age=31536000, immutable"];
  return Object.values(JSON.parse(readFileSync(file, "utf8")))
    .flatMap(({ href }) => [
      { path: href, headers: [own] },
      { path: `${href}index.html`, headers: [own] },
      { path: `${href}walk/*`, headers: [year] },
      { path: `${href}tour.json`, headers: [year] },
    ])
    .concat({ path: "/assets/*", headers: [own, year] });
}
