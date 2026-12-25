"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { arrivedByTransition, useGradual } from "@/lib/gradual";
import { idlePause, markBusy } from "@/lib/idle";
import { CAROUSEL_SIZES, EAGER_SLIDES, FIRST_SLIDES, FIRST_SLIDES_PHONE, GRID_SIZES, isUnoptimized, warmOnHover } from "@/lib/sheet-image";
import type { Sheet } from "@/lib/types";
import styles from "./SheetGallery.module.css";

/* Код полноэкранного просмотра — отдельным чанком: исполнение скриптов страницы
   в момент перехода — заметная часть фриза открытия проекта (на телефоне особенно).
   Просмотр монтируется в простое после перехода или при первом открытии листа. */
const SheetViewer = dynamic(() => import("./SheetViewer"), { ssr: false });

interface Props {
  sheets: Sheet[];
  projectTitle: string;
  /** "grid" — сетка листов, "carousel" — горизонтальная лента с кнопками. */
  layout?: "grid" | "carousel";
  /** Чертежи ещё не готовы: лента размыта, листы не открываются, поверх — эта надпись. */
  locked?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Лист ленты. memo — чтобы лента, которая пополняется порциями, не перерисовывала уже стоящие листы. */
const Slide = memo(function Slide({
  sheet: s,
  i,
  carousel,
  open,
  thumbs,
}: {
  sheet: Sheet;
  i: number;
  carousel: boolean;
  open: (i: number) => void;
  thumbs: RefObject<(HTMLElement | null)[]>;
}) {
  return (
    <li
      className={carousel ? styles.slide : `${styles.item} rise`}
      style={
        carousel
          ? ({ "--i": Math.min(i, 6) } as React.CSSProperties)
          : { animationRange: `entry 0% entry ${30 + (i % 3) * 10}%` }
      }
    >
      <button
        type="button"
        className={styles.thumb}
        onClick={() => open(i)}
        {...warmOnHover(s.src)}
        aria-label={`Лист ${s.number}. ${s.title}`}
      >
        <span className={styles.paper} ref={(el) => void (thumbs.current[i] = el)}>
          <Image
            src={s.src}
            alt=""
            width={s.width}
            height={s.height}
            sizes={carousel ? CAROUSEL_SIZES : GRID_SIZES}
            unoptimized={isUnoptimized(s.src)}
            // Первые листы карусели грузим сразу — они видны при переходе на страницу
            loading={carousel && i < EAGER_SLIDES ? "eager" : undefined}
          />
        </span>
        <span className={styles.caption}>
          <span className={styles.num}>{pad(s.number)}</span>
          <span className={styles.title}>{s.title}</span>
        </span>
      </button>
    </li>
  );
});

/**
 * Дошла ли лента до краёв. Сравниваем крайние листы с видимой областью —
 * надёжнее, чем scrollLeft, который при дробном масштабе не доходит до максимума.
 */
function trackEdges(t: HTMLElement) {
  const first = t.firstElementChild;
  const last = t.lastElementChild;
  if (!first || !last) return { start: true, end: true };
  const box = t.getBoundingClientRect();
  const inset = parseFloat(getComputedStyle(t).paddingLeft) || 0;
  return {
    start: first.getBoundingClientRect().left >= box.left + inset - 2,
    end: last.getBoundingClientRect().right <= box.right - inset + 2,
  };
}

/**
 * Сетка или карусель листов А3 + полноэкранный просмотр на нативном <dialog>.
 * Открытый лист отражается в адресе как #sheet-N, чтобы на него можно было сослаться.
 */
export default function SheetGallery({ sheets, projectTitle, layout = "grid", locked }: Props) {
  const carousel = layout === "carousel";
  const total = sheets.length;
  const [index, setIndex] = useState<number | null>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  // Градиентный фон панели (.sheetsGlow в page.module.css) едет вместе с лентой
  const glowRef = useRef<HTMLElement | null>(null);
  const trackPos = useRef(0);
  // Пришли переходом со страницы (View Transition): листы въезжают, когда страница уже раскрылась
  const [slidesDelay] = useState(() =>
    arrivedByTransition() ? "1.1s" : "0.25s",
  );
  // После перехода — сначала листы, которые видно; остальные — когда въезд доиграл
  // (последний лист: 1,1 с + 6 шагов по 90 мс + анимация 0,9 с)
  const first = typeof window !== "undefined" && window.innerWidth <= 760 ? FIRST_SLIDES_PHONE : FIRST_SLIDES;
  const { count, hurry } = useGradual(sheets.length, carousel ? first : sheets.length, 2600);
  const thumbs = useRef<(HTMLElement | null)[]>([]);

  const open = useCallback((i: number) => setIndex(i), []);
  const close = useCallback(() => setIndex(null), []);
  const origin = useCallback((i: number) => thumbs.current[i] ?? null, []);

  // Просмотр листа монтируем в простое (или сразу при первом открытии):
  // его модуль и рендер не должны попадать в переход на страницу
  const [viewerReady, setViewerReady] = useState(false);
  useEffect(() => {
    let on = true;
    void idlePause({ quiet: true }).then(() => {
      if (on) setViewerReady(true);
    });
    return () => {
      on = false;
    };
  }, []);

  // Пока листы въезжают после перехода, главный поток занят (markBusy): на сенсорных
  // устройствах процессор слабый, и срочные шаги сборки 3D-макета (по 100–250 мс)
  // рвали въезд листов. На десктопе шаги по 20–50 мс — макет не ждём.
  useEffect(() => {
    if (!carousel || slidesDelay !== "1.1s") return;
    if (!window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;
    // Последний лист: задержка 1.1 с + 6 шагов по 90 мс + анимация 0.9 с
    markBusy(performance.now() + 2700);
  }, [carousel, slidesDelay]);

  // Открытие по ссылке вида #sheet-12
  useEffect(() => {
    const m = window.location.hash.match(/^#sheet-(\d+)$/);
    if (!m || locked) return;
    const i = sheets.findIndex((s) => s.number === Number(m[1]));
    if (i >= 0) setIndex(i);
  }, [sheets, locked]);

  // Открытый лист — в адресе (#sheet-N)
  useEffect(() => {
    if (index !== null) history.replaceState(null, "", `#sheet-${sheets[index].number}`);
    else if (window.location.hash.startsWith("#sheet-")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, [index, sheets]);

  // Края ленты — не чаще раза за кадр и без перерисовки, если ничего не поменялось
  // (прокрутка шлёт десятки событий, а замер заставляет браузер пересчитать раскладку)
  const edgesFrame = useRef(0);
  const updateEdges = useCallback(() => {
    if (edgesFrame.current) return;
    edgesFrame.current = requestAnimationFrame(() => {
      edgesFrame.current = 0;
      const t = trackRef.current;
      if (!t) return;
      const next = trackEdges(t);
      setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
      // Доля прокрутки ленты 0…1 — градиент под листами плавно едет вместе с ними
      // (только transform на слое, без перерисовки; дробные значения ниже 0.002 не шлём)
      // Пока стоят не все листы (useGradual) — считаем от полной длины ленты
      const slide = t.firstElementChild as HTMLElement | null;
      const absent = (total - t.childElementCount) * ((slide?.offsetWidth ?? 0) + (parseFloat(getComputedStyle(t).columnGap) || 0));
      const range = t.scrollWidth - t.clientWidth + absent;
      const p = range > 0 ? Math.min(1, Math.max(0, t.scrollLeft / range)) : 0;
      if (Math.abs(p - trackPos.current) >= 0.002) {
        trackPos.current = p;
        // Сдвиг — прямо на слое градиента: переменная на панели заставляла пересчитывать вид
        // всех листов ленты (190 элементов) на каждом кадре прокрутки
        glowRef.current ??= t.closest("[data-sheets-panel]")?.querySelector<HTMLElement>("[data-sheets-glow]") ?? null;
        if (glowRef.current) glowRef.current.style.transform = `translate3d(${(p * -50).toFixed(2)}%, 0, 0)`;
      }
    });
  }, [total]);
  useEffect(() => () => cancelAnimationFrame(edgesFrame.current), []);

  useEffect(() => {
    if (!carousel) return;
    updateEdges();
    window.addEventListener("resize", updateEdges);
    return () => window.removeEventListener("resize", updateEdges);
  }, [carousel, updateEdges, count]);

  // Колесо мыши над лентой листает листы по одному. На краю ленты страница
  // не прокручивается, пока продолжается то же движение колеса, — только после паузы.
  useEffect(() => {
    const t = trackRef.current;
    if (!carousel || !t) return;
    const GESTURE_GAP = 450;
    let lockedUntil = 0;
    let lastWheel = -Infinity;
    const onTouch = () => hurry();
    const onWheel = (e: WheelEvent) => {
      hurry();
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const now = performance.now();
      const sameGesture = now - lastWheel < GESTURE_GAP;
      const dir = Math.sign(e.deltaY);
      const edge = trackEdges(t);
      const atEdge = (dir < 0 && edge.start) || (dir > 0 && edge.end);
      if (atEdge) {
        if (sameGesture) {
          e.preventDefault();
          lastWheel = now;
        }
        return;
      }
      e.preventDefault();
      lastWheel = now;
      if (now < lockedUntil) return;
      lockedUntil = now + 380;
      const slide = t.firstElementChild as HTMLElement | null;
      const gap = parseFloat(getComputedStyle(t).columnGap) || 0;
      t.scrollBy({ left: dir * (slide ? slide.offsetWidth + gap : t.clientWidth), behavior: "smooth" });
    };
    t.addEventListener("wheel", onWheel, { passive: false });
    t.addEventListener("pointerdown", onTouch, { passive: true });
    return () => {
      t.removeEventListener("wheel", onWheel);
      t.removeEventListener("pointerdown", onTouch);
    };
  }, [carousel, hurry]);

  const scrollTrack = (d: number) => {
    const t = trackRef.current;
    // Прокрутка почти на целое окно — нужны все листы
    flushSync(() => hurry(true));
    if (t) t.scrollBy({ left: d * t.clientWidth * 0.9, behavior: "smooth" });
  };

  const items = useMemo(
    () =>
      sheets.map((s) => ({
        key: s.number,
        src: s.src,
        width: s.width,
        height: s.height,
        title: `Лист ${pad(s.number)} · ${s.title}`,
        alt: `Лист ${s.number}. ${s.title}`,
      })),
    [sheets],
  );

  return (
    <>
      <div
        className={carousel ? styles.carousel : undefined}
        style={carousel ? ({ "--slides-delay": slidesDelay } as React.CSSProperties) : undefined}
        // inert — ни нажатий, ни фокуса с клавиатуры, ни колеса по ленте
        inert={locked ? true : undefined}
        data-locked={locked ? "" : undefined}
      >
        {locked && <p className={styles.lockedLabel}>{locked}</p>}
        <ul
          ref={carousel ? trackRef : undefined}
          className={
            carousel
              ? [styles.track, !edges.start && styles.fadeStart, !edges.end && styles.fadeEnd].filter(Boolean).join(" ")
              : styles.grid
          }
          onScroll={carousel ? updateEdges : undefined}
        >
          {(count < sheets.length ? sheets.slice(0, count) : sheets).map((s, i) => (
            <Slide key={s.number} sheet={s} i={i} carousel={carousel} open={open} thumbs={thumbs} />
          ))}
        </ul>

        {carousel && sheets.length > 1 && (
          <div className={styles.trackNav}>
            <button type="button" className={styles.iconBtn} onClick={() => scrollTrack(-1)} disabled={edges.start} aria-label="Прокрутить листы назад">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button type="button" className={styles.iconBtn} onClick={() => scrollTrack(1)} disabled={edges.end} aria-label="Прокрутить листы вперёд">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        )}

      </div>

      {(viewerReady || index !== null) && (
        <SheetViewer
          items={items}
          index={index}
          onIndexChange={setIndex}
          onClose={close}
          projectTitle={projectTitle}
          origin={origin}
        />
      )}
    </>
  );
}
