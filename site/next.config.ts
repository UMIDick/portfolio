import type { NextConfig } from "next";

/** Готовые HTML для бесплатного статического хостинга Railway — scripts/build-static.mjs */
const staticConfig: NextConfig = {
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
  output: "standalone",
  // Копия прогулки XONADON (scripts/copy-walk.mjs) — готовая страница в public/
  async rewrites() {
    return [{ source: "/c/:walk", destination: "/c/:walk/index.html" }];
  },
};

export default process.env.STATIC_SITE ? staticConfig : nextConfig;
