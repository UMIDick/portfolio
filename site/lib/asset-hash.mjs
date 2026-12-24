import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

/** Меняется, когда меняется обработка файлов при сборке (качество уменьшенных копий) — а не сам файл. */
const RECIPE = "1";
/** Папки public/, чьи файлы в статической сборке получают адрес с версией. */
export const HASHED_DIRS = ["icons", "projects", "warm"];

const cache = new Map();
/** Версия файла из public/ — по содержимому (src — «/projects/…»). Одна функция на сайт и на сборку. */
export function assetHash(src) {
  if (!cache.has(src)) {
    const bytes = readFileSync(path.join(process.cwd(), "public", src));
    cache.set(src, createHash("sha256").update(RECIPE).update(bytes).digest("hex").slice(0, 10));
  }
  return cache.get(src);
}
