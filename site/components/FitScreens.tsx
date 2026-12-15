"use client";

import { useEffect } from "react";

/* Экраны с data-fit (пока «Резюме») на низких окнах ужимаются целиком, чтобы
   помещаться в окно без прокрутки: CSS zoom на первом дочернем блоке экрана.
   Нужно, например, ноутбуку 1920×1080 с масштабом Windows 150 % — окно браузера
   там ~580 px по высоте, а раздел свёрстан под ~900 px.
   Масштаб считается при загрузке и смене размера окна (не при раскрытии карточек:
   раскрытое описание программы, как и раньше, удлиняет раздел вниз).
   На телефонах (≤760 px) не ужимаем — там страница идёт в одну колонку с прокруткой. */

/** Мельче этого не ужимаем — дальше текст становится нечитаемым, пусть лучше прокрутка. */
const MIN_FIT = 0.6;

function fitAll() {
  const narrow = window.innerWidth <= 760;
  document.querySelectorAll<HTMLElement>("[data-fit]").forEach((section) => {
    const inner = section.firstElementChild as HTMLElement | null;
    if (!inner) return;
    if (narrow) {
      inner.style.zoom = "";
      return;
    }
    const current = parseFloat(getComputedStyle(inner).zoom) || 1;
    const natural = inner.getBoundingClientRect().height / current;
    const cs = getComputedStyle(section);
    const avail = window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const fit = Math.max(MIN_FIT, Math.min(1, avail / natural));
    inner.style.zoom = fit >= 0.995 ? "" : fit.toFixed(3);
  });
}

export default function FitScreens() {
  useEffect(() => {
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fitAll);
    };
    fitAll();
    // Шрифты догружаются позже первой раскладки — пересчитать, когда готовы.
    document.fonts?.ready.then(schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return null;
}
