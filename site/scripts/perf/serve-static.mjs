/**
 * Сервер статической сборки для замеров — отдаёт файлы так же, как бесплатный статический хостинг
 * Railway (проверено 25.12.2026 curl -I): brotli у текста, ETag у всего, Cache-Control из _headers,
 * а без правила — «max-age=0, must-revalidate». От этого зависит повторный заход: браузер
 * переспрашивает каждый файл (304).
 * node scripts/perf/serve-static.mjs [папка=out] [порт=3011]
 */
import http from "node:http";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const ROOT = path.resolve(process.argv[2] ?? "out");
const PORT = Number(process.argv[3] ?? 3011);
const TYPES = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", webp: "image/webp", ico: "image/x-icon", ttf: "font/ttf", woff2: "font/woff2",
  wasm: "application/wasm", txt: "text/plain; charset=utf-8", webmanifest: "application/manifest+json",
};
const TEXT = new Set(["html", "js", "css", "json", "svg", "ttf", "txt", "webmanifest"]);
/** _headers: путь (со * в конце или середине) → заголовки. */
const rules = [];
if (existsSync(path.join(ROOT, "_headers"))) {
  let cur = null;
  for (const line of readFileSync(path.join(ROOT, "_headers"), "utf8").split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (!/^\s/.test(line)) rules.push((cur = { re: new RegExp("^" + line.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"), h: {} }));
    else cur.h[line.split(":")[0].trim().toLowerCase()] = line.slice(line.indexOf(":") + 1).trim();
  }
}
const cache = new Map();
const load = (file) => {
  const mtime = statSync(file).mtimeMs;
  const c = cache.get(file);
  if (c?.mtime === mtime) return c;
  const raw = readFileSync(file);
  const ext = file.split(".").pop().toLowerCase();
  const br = TEXT.has(ext) && raw.length > 512 ? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }) : null;
  const e = { mtime, raw, br, type: TYPES[ext] ?? "application/octet-stream", etag: `"${createHash("sha1").update(raw).digest("hex")}"` };
  cache.set(file, e);
  return e;
};
http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    const file = [url, url + ".html", path.posix.join(url, "index.html")]
      .map((u) => path.join(ROOT, u))
      .find((f) => f.startsWith(ROOT) && existsSync(f) && statSync(f).isFile());
    if (!file && !existsSync(path.join(ROOT, "404.html"))) return res.writeHead(404).end();
    const e = load(file ?? path.join(ROOT, "404.html"));
    const h = { "content-type": e.type, etag: e.etag, "cache-control": "public, max-age=0, must-revalidate" };
    for (const r of rules) if (r.re.test(url)) Object.assign(h, r.h);
    if (process.env.NO_DIP) delete h["document-isolation-policy"]; // как в браузере без отдельного процесса для прогулки
    if (file && req.headers["if-none-match"] === e.etag) {
      res.writeHead(304, h);
      return res.end();
    }
    const br = e.br && /\bbr\b/.test(req.headers["accept-encoding"] ?? "");
    const body = br ? e.br : e.raw;
    if (br) h["content-encoding"] = "br";
    h["content-length"] = body.length;
    res.writeHead(file ? 200 : 404, h);
    res.end(req.method === "HEAD" ? undefined : body);
  })
  .listen(PORT, "127.0.0.1", () => console.log(`${ROOT} → http://127.0.0.1:${PORT}`));
