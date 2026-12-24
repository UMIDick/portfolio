/**
 * Адреса картинок для статической сборки (scripts/build-static.mjs): сервера, который сжимает фото
 * на лету, там нет, поэтому уменьшенные копии готовы заранее в /i/<ширина>/…webp.
 */
export default function staticImage({ src, width }: { src: string; width: number }): string {
  if (!/\.(png|jpe?g)$/i.test(src)) return src;
  return `/i/${width}${src.replace(/\.\w+$/, "")}.webp`;
}
