import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { walkHeaders } from "./scripts/walk/headers.mjs";

/** Отпечаток кода сайта: по нему браузер понимает, что прогрев видеокарты уже был для этой сборки (lib/gpu-warm.ts). */
const build = createHash("sha256");
for (const dir of ["app", "components"])
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => /\.(css|tsx?)$/.test(f.name)).map((f) => path.join(f.parentPath, f.name)).sort())
    build.update(readFileSync(f));
const env = { NEXT_PUBLIC_BUILD: build.digest("hex").slice(0, 10) };

/** Готовые HTML для бесплатного статического хостинга Railway — scripts/build-static.mjs */
const staticConfig: NextConfig = {
  env,
  output: "export",
  images: {
    loader: "custom",
    loaderFile: "./lib/static-image.ts",
    deviceSizes: [640, 1080, 1600, 2560],
    imageSizes: [320],
  },
};

const nextConfig: NextConfig = {
  // Для Docker/Railway: самодостаточный сервер в .next/standalone
  env,
  output: "standalone",
  // Копия прогулки XONADON (scripts/copy-walk.mjs) — готовая страница в public/
  async rewrites() {
    return [{ source: "/c/:walk", destination: "/c/:walk/index.html" }];
  },
  async headers() {
    // Адрес без косой черты на конце: с ней сервер Next перенаправляет сюда же
    return walkHeaders("public").map(({ path: p, headers }) => ({
      source: p.replace(/\/$/, "").replace(/\*$/, ":file*"),
      headers: headers.map(([key, value]) => ({ key, value })),
    }));
  },
};

export default process.env.STATIC_SITE ? staticConfig : nextConfig;
