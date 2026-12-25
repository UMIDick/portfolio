"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useGradual } from "@/lib/gradual";
import { warmOnHover } from "@/lib/sheet-image";
import { whenUnlocked } from "@/lib/vt-lock";
import type { Sheet } from "@/lib/types";
import styles from "./RenderStrip.module.css";

/** Кадров за один раз: 40 разом — остановка в 40 мс на медленном процессоре. */
const STEP = 14;

const SheetViewer = dynamic(() => import("./SheetViewer"), { ssr: false });

const Render = memo(function Render({
  render: r,
  i,
  open,
  thumbs,
}: {
  render: Sheet;
  i: number;
  open: (i: number) => void;
  thumbs: RefObject<(HTMLElement | null)[]>;
}) {
  return (
    <li className={styles.item} style={{ aspectRatio: `${r.width} / ${r.height}` }}>
      <button
        type="button"
        className={styles.thumb}
        ref={(el) => void (thumbs.current[i] = el)}
        {...warmOnHover(r.src)}
        onClick={() => open(i)}
        aria-label={`${r.title}, рендер ${r.number} — открыть`}
      >
        <Image src={r.src} alt="" width={r.width} height={r.height} sizes="300px" />
      </button>
    </li>
  );
});

/**
 * Карусель рендеров проекта (просьба владельца, 24.12): лента кадров одной высоты, по нажатию —
 * тот же полноэкранный просмотр, что у листов; в нём исходный файл без пересжатия.
 */
export default function RenderStrip({ renders, projectTitle }: { renders: Sheet[]; projectTitle: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const [everOpened, setEverOpened] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: false });
  const track = useRef<HTMLUListElement>(null);
  const thumbs = useRef<(HTMLElement | null)[]>([]);
  const origin = useCallback((i: number) => thumbs.current[i] ?? null, []);
  const close = useCallback(() => setIndex(null), []);
  const open = useCallback((i: number) => {
    setEverOpened(true);
    setIndex(i);
  }, []);
  // Лента на втором экране: после перехода на страницу кадры ставятся, когда экран открыли (lib/vt-lock)
  const { count, hurry } = useGradual(renders.length, 0, 0, STEP);

  const update = useCallback(() => {
    const t = track.current;
    if (!t) return;
    const start = t.scrollLeft < 4;
    const end = t.scrollLeft > t.scrollWidth - t.clientWidth - 4;
    setEdges((p) => (p.start === start && p.end === end ? p : { start, end }));
  }, []);

  const scroll = useCallback((d: number) => {
    const t = track.current;
    flushSync(() => hurry(true));
    if (t) t.scrollBy({ left: d * t.clientWidth * 0.8, behavior: "smooth" });
  }, [hurry]);

  // Колесо над лентой листает её; на краю страница не уходит, пока идёт то же движение колеса
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    let last = -Infinity;
    let locked = 0;
    const onTouch = () => hurry();
    const onWheel = (e: WheelEvent) => {
      hurry();
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const now = performance.now();
      const same = now - last < 450;
      const dir = Math.sign(e.deltaY);
      const atEdge = dir < 0 ? t.scrollLeft < 4 : t.scrollLeft > t.scrollWidth - t.clientWidth - 4;
      if (atEdge && !same) return;
      e.preventDefault();
      last = now;
      if (atEdge || now < locked) return;
      locked = now + 300;
      t.scrollBy({ left: dir * t.clientWidth * 0.4, behavior: "smooth" });
    };
    t.addEventListener("wheel", onWheel, { passive: false });
    t.addEventListener("pointerdown", onTouch, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      t.removeEventListener("wheel", onWheel);
      t.removeEventListener("pointerdown", onTouch);
      window.removeEventListener("resize", update);
    };
  }, [update, hurry]);

  // Лента появилась или пополнилась — край мог сдвинуться. Не сразу: экран ещё закрыт (lib/vt-lock), и замер
  // посреди перехода заставлял браузер раскладывать его отдельно, ~30 мс на телефоне
  useEffect(() => {
    let on = true;
    let raf = 0;
    void whenUnlocked().then(() => {
      if (on) raf = requestAnimationFrame(update);
    });
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [update, count]);

  const items = useMemo(
    () =>
      renders.map((r) => ({
        key: r.number,
        src: r.src,
        width: r.width,
        height: r.height,
        title: r.title,
        alt: `${projectTitle}: ${r.title.toLowerCase()}, рендер ${r.number}`,
      })),
    [renders, projectTitle],
  );

  return (
    <div className={styles.strip} role="group" aria-label="Рендеры">
      <ul ref={track} className={styles.track} onScroll={update} data-start={edges.start || undefined} data-end={edges.end || undefined}>
        {(count < renders.length ? renders.slice(0, count) : renders).map((r, i) => (
          <Render key={r.number} render={r} i={i} open={open} thumbs={thumbs} />
        ))}
      </ul>
      <button type="button" className={`${styles.nav} ${styles.prev}`} onClick={() => scroll(-1)} disabled={edges.start} aria-label="Рендеры назад">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <button type="button" className={`${styles.nav} ${styles.next}`} onClick={() => scroll(1)} disabled={edges.end} aria-label="Рендеры вперёд">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
      {everOpened && (
        <SheetViewer items={items} index={index} onIndexChange={setIndex} onClose={close} projectTitle={projectTitle} origin={origin} />
      )}
    </div>
  );
}
