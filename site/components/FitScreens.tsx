"use client";

import { useLayoutEffect } from "react";
import { idlePause } from "@/lib/idle";

/* Экраны с data-fit (пока «Резюме») на низких окнах ужимаются целиком, чтобы
   помещаться в окно без прокрутки: CSS zoom на первом дочернем блоке экрана.
   Нужно, например, ноутбуку 1920×1080 с масштабом Windows 150 % — окно браузера
   там ~580 px по высоте, а раздел свёрстан под ~900 px.
   Масштаб считается при загрузке и смене размера окна (не при раскрытии карточек:
   раскрытое описание программы, как и раньше, удлиняет раздел вниз).
   Монтируется в PageSheet главной — заново при каждом приходе на неё.
   На телефонах (≤760 px) не ужимаем — там страница идёт в одну колонку с прокруткой. */

/** Мельче этого не ужимаем — дальше текст становится нечитаемым, пусть лучше прокрутка. */
const MIN_FIT = 0.6;

/** Посчитанный масштаб — по разделу и размеру окна: при возврате на главную раздел создаётся заново,
    и масштаб ставится сразу, без замера (раньше не ставился вовсе — раздел оставался во весь рост). */
const known = new Map<string, string>();

export function fitAll() {
  const narrow = window.innerWidth <= 760;
  document.querySelectorAll<HTMLElement>("[data-fit]").forEach((section) => {
    const inner = section.firstElementChild as HTMLElement | null;
    if (!inner) return;
    if (narrow) {
      if (inner.style.zoom) inner.style.zoom = "";
      return;
    }
    const current = parseFloat(inner.style.zoom) || 1;
    const natural = inner.getBoundingClientRect().height / current;
    const cs = getComputedStyle(section);
    const avail = window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const fit = Math.max(MIN_FIT, Math.min(1, avail / natural));
    const zoom = fit >= 0.995 ? "" : fit.toFixed(3);
    if (inner.style.zoom !== zoom) inner.style.zoom = zoom;
    known.set(`${section.id} ${window.innerWidth}×${window.innerHeight}`, zoom);
  });
}

/** Поставить масштаб, посчитанный раньше для этого размера окна; false — такого ещё нет. */
function fitKnown() {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-fit]")).every((section) => {
    const zoom = known.get(`${section.id} ${window.innerWidth}×${window.innerHeight}`);
    if (zoom === undefined) return false;
    (section.firstElementChild as HTMLElement).style.zoom = zoom;
    return true;
  });
}

/** Раньше этого времени от загрузки (мс) не мерим: играет интро. */
const INTRO_DONE = 2800;
const START = ["wheel", "touchstart", "pointerdown", "keydown", "scroll"] as const;

export default function FitScreens() {
  useLayoutEffect(() => {
    let raf = 0;
    let done = false;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fitAll);
    };
    const first = () => {
      if (done) return;
      done = true;
      for (const t of START) window.removeEventListener(t, first, true);
      fitAll();
      // Второй замер — уже в новом масштабе: высота строк округляется иначе, масштаб уточняется
      schedule();
    };
    if (!fitKnown()) {
      if (window.scrollY > 1 || window.location.hash) {
        fitAll();
        // Шрифты догружаются позже первой раскладки — пересчитать, когда готовы.
        document.fonts?.ready.then(schedule);
      } else {
        // Заход на обложку: раздела ещё не видно. Замер — это раскладка всей страницы (~55 мс на
        // медленном процессоре), и он попадал в самую загрузку; ждём шрифт и паузу. Начал листать
        // раньше — считаем сразу, до первого кадра прокрутки
        for (const t of START) window.addEventListener(t, first, { capture: true, passive: true });
        void (async () => {
          await document.fonts?.ready;
          await new Promise((r) => setTimeout(r, Math.max(0, INTRO_DONE - performance.now())));
          await idlePause({ calm: true });
          first();
        })();
      }
    }
    window.addEventListener("resize", schedule);
    return () => {
      done = true;
      cancelAnimationFrame(raf);
      for (const t of START) window.removeEventListener(t, first, true);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return null;
}
