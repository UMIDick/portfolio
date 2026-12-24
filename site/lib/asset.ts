import "server-only";
import { assetHash } from "./asset-hash.mjs";

/**
 * Адрес файла из public/ с версией: в статической сборке — «/h/<версия>/projects/…», версия — по содержимому.
 * Такие адреса браузер хранит год и не переспрашивает (`_headers` в scripts/build-static.mjs), а поменялась
 * картинка — поменялся и адрес, старую никто не увидит. Файлы раскладывает по этим адресам сборка.
 * В обычной сборке (`npm run dev`, `npm run start`) адрес прежний.
 */
export const asset = (src: string) => (process.env.STATIC_SITE ? `/h/${assetHash(src)}${src}` : src);
