/**
 * Адреса картинок для статической сборки (scripts/build-static.mjs): сервера, который сжимает фото
 * на лету, там нет, поэтому уменьшенные копии готовы заранее. Адрес с версией (lib/asset.ts)
 * «/h/<версия>/projects/…/01.jpg» → «/h/<версия>/i/<ширина>/projects/…/01.webp».
 */
export default function staticImage({ src, width }: { src: string; width: number }): string {
  const m = src.match(/^(\/h\/[^/]+)(\/.+)\.(?:png|jpe?g|webp)$/i);
  return m ? `${m[1]}/i/${width}${m[2]}.webp` : src;
}
