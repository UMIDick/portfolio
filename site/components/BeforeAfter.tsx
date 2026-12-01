"use client";

import Image from "next/image";
import { useCallback, useRef, useState } from "react";
import styles from "./CasePage.module.css";

interface Img {
  src: string;
  width: number;
  height: number;
  caption: string;
}

/**
 * «До / после» ползунком: «до» слева, «после» справа, граница тянется мышью или пальцем
 * (вертикальная прокрутка пальцем не перехватывается — `touch-action: pan-y`), с клавиатуры —
 * стрелками на ползунке. Оба кадра одного размера (готовит `npm run frames`).
 */
export default function BeforeAfter({ before, after, sizes }: { before: Img; after: Img; sizes: string }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);

  const fromX = useCallback((x: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    setPos(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)));
  }, []);

  return (
    <div
      ref={box}
      className={styles.ba}
      style={{ aspectRatio: `${after.width} / ${after.height}`, ["--pos" as string]: `${pos}%` }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        drag.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        fromX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (drag.current === e.pointerId) fromX(e.clientX);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <Image src={after.src} alt={after.caption} fill sizes={sizes} draggable={false} />
      <div className={styles.baBefore} aria-hidden="true">
        <Image src={before.src} alt="" fill sizes={sizes} draggable={false} />
      </div>
      <span className={`${styles.baLabel} ${styles.baLabelBefore}`} aria-hidden="true">
        Было
      </span>
      <span className={`${styles.baLabel} ${styles.baLabelAfter}`} aria-hidden="true">
        Стало
      </span>
      <span className={styles.baLine} aria-hidden="true">
        <span className={styles.baKnob}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
          </svg>
        </span>
      </span>
      <input
        className={styles.baRange}
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(pos)}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label={`Сравнение «было / стало»: ${before.caption} → ${after.caption}`}
      />
    </div>
  );
}
