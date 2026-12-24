"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { warmSheet } from "@/lib/sheet-image";
import type { Sheet } from "@/lib/types";
import styles from "./RenderStrip.module.css";

const SheetViewer = dynamic(() => import("./SheetViewer"), { ssr: false });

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

  const update = useCallback(() => {
    const t = track.current;
    if (!t) return;
    const start = t.scrollLeft < 4;
    const end = t.scrollLeft > t.scrollWidth - t.clientWidth - 4;
    setEdges((p) => (p.start === start && p.end === end ? p : { start, end }));
  }, []);

  const scroll = useCallback((d: number) => {
    const t = track.current;
    if (t) t.scrollBy({ left: d * t.clientWidth * 0.8, behavior: "smooth" });
  }, []);

  // Колесо над лентой листает её; на краю страница не уходит, пока идёт то же движение колеса
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    let last = -Infinity;
    let locked = 0;
    const onWheel = (e: WheelEvent) => {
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
    update();
    window.addEventListener("resize", update);
    return () => {
      t.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", update);
    };
  }, [update]);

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
        {renders.map((r, i) => (
          <li key={r.number} className={styles.item} style={{ aspectRatio: `${r.width} / ${r.height}` }}>
            <button
              type="button"
              className={styles.thumb}
              ref={(el) => void (thumbs.current[i] = el)}
              onPointerEnter={() => warmSheet(r.src)}
              onFocus={() => warmSheet(r.src)}
              onClick={() => {
                setEverOpened(true);
                setIndex(i);
              }}
              aria-label={`${r.title}, рендер ${r.number} — открыть`}
            >
              <Image src={r.src} alt="" width={r.width} height={r.height} sizes="300px" />
            </button>
          </li>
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
