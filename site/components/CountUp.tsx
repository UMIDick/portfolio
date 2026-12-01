"use client";

import { useEffect, useRef } from "react";

const DURATION = 1400;
const ease = (t: number) => 1 - (1 - t) ** 3;
const NBSP = String.fromCharCode(0xa0);

/** Целое число с неразрывными пробелами по разрядам, как в тексте кейса: 8 101, 48 808. */
const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);

/** «8 101» → [«», 8101, «»]; «≈ 10 600 м²» → [«≈ », 10600, « м²»]; дроби («0,001 мм») — null. */
function parse(value: string): [string, number, string] | null {
  const m = value.match(/^(\D*?)(\d{1,3}(?:[ \u00a0]\d{3})*)(?![,.]\d)(.*)$/);
  return m ? [m[1], Number(m[2].replace(/\D/g, "")), m[3]] : null;
}

/**
 * Число в полосе ключевых цифр: при первом появлении в окне «набегает» от нуля.
 * На сервере и без JS — сразу итоговое значение; дроби и числа меньше 10
 * не анимируются — просто появляются вместе с полосой.
 */
export default function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = value.replace(/(\d) (?=\d{3}\b)/g, `$1${NBSP}`);

  useEffect(() => {
    const el = ref.current;
    const parts = parse(value);
    if (!el || !parts || parts[1] < 10) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const [pre, target, post] = parts;
    let raf = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min((now - start) / DURATION, 1);
          el.textContent = `${pre}${group(Math.round(target * ease(t)))}${post}`;
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = text;
    };
  }, [value, text]);

  return (
    <span ref={ref} className={className}>
      {text}
    </span>
  );
}
