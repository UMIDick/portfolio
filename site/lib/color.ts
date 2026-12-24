/** «#c08aa5» → «192, 138, 165» — для rgba() в CSS. Градиенты на color-mix видеокарта рисует отдельной,
    более тяжёлой программой, поэтому цвета с прозрачностью для них собираются здесь. */
export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");

/** Блик карточки программы: цвет логотипа, на 45 % притушенный почти чёрным (#05060d), с прозрачностью 70 %. */
export function sheen(hex: string) {
  const dark = [5, 6, 13];
  const c = [1, 3, 5].map((i, k) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55 + dark[k] * 0.45));
  return `rgba(${c.join(", ")}, 0.7)`;
}
