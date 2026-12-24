"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { isRecentArrival } from "./arrival";
import { isBusy } from "./idle";
import { whenUnlocked } from "./vt-lock";

/** Пришли на страницу переходом (View Transition), а не открыли её адресом. */
export const arrivedByTransition = () =>
  typeof window !== "undefined" && ["proj-open", "proj-next", "proj-prev"].some(isRecentArrival);

/**
 * Длинная лента после перехода на страницу: сначала только первые `first` элементов (все, что видно),
 * остальные — порциями по `step`, когда переход и въезд листов закончились (`after` мс от появления).
 * Порция готовится частями между кадрами (startTransition), в кадр попадает только вставка.
 * Создание и раскладка всех 38 листов и 40 рендеров попадали в сам переход — застывший кадр.
 * При обычном открытии страницы (и в готовом HTML) лента сразу целиком.
 * hurry() — посетитель взялся за ленту: дальше не ждать; hurry(true) — нужны все прямо сейчас.
 */
export function useGradual(total: number, first: number, after: number, step = total) {
  const [count, setCount] = useState(() => (arrivedByTransition() ? Math.min(first, total) : total));
  const rush = useRef(false);
  const born = useRef<number | null>(null);
  const full = count >= total;

  useEffect(() => {
    if (full) return;
    let on = true;
    let timer = 0;
    const start = (born.current ??= performance.now());
    const add = () => {
      if (!on) return;
      if (!rush.current && (isBusy() || performance.now() - start < after)) {
        // Проверяем часто: взялись за ленту — порции пойдут уже со следующего кадра
        timer = window.setTimeout(add, 50);
        return;
      }
      startTransition(() => setCount((n) => Math.min(total, n + step)));
    };
    void whenUnlocked().then(() => (timer = window.setTimeout(add, 30)));
    return () => {
      on = false;
      clearTimeout(timer);
    };
    // count — следующая порция после того, как встала предыдущая
  }, [count, full, total, after, step]);

  const hurry = useCallback(
    (now?: boolean) => {
      rush.current = true;
      if (now === true) setCount(total);
    },
    [total],
  );
  return { count, full, hurry };
}
