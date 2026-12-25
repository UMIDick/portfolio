"use client";

import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { idlePause } from "@/lib/idle";
import type { Walk } from "@/lib/types";
import { coverPage } from "@/lib/vt-lock";
import styles from "./WalkCover.module.css";

/** Сколько кнопка «Войти» должна пробыть на экране, прежде чем готовить прогулку. */
const LOOK_MS = 1200;
/** Ушёл от кнопки (или на другую вкладку) на столько — готовая прогулка отдаёт память; файлы остаются в кэше. */
const LEFT_MS = 20_000;
/** Сеть с большой задержкой, но не медленнее этого, Мбит/с, — готовим, как обычно. */
const FAST_MBIT = 4;

type Phase =
  | "idle" // прогулки нет
  | "wait" // готовится невидимо, посетитель ещё не вошёл
  | "open";

type Net = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
/**
 * Скорость сети по крупным файлам, которые страница уже скачала, Мбит/с. При повторном заходе всё из кэша и мерить
 * нечего — берём прошлую, не старше суток; нет и её — undefined.
 */
const speed = () => {
  const list = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((e) => e.transferSize > 150_000);
  try {
    if (!list.length) {
      const [mbit, at] = (localStorage.getItem("net-mbit") ?? "").split(" ").map(Number);
      return Date.now() - at < 86_400_000 ? mbit : undefined;
    }
    const now = Math.max(...list.map((e) => (e.transferSize * 8) / 1000 / Math.max(1, e.responseEnd - e.responseStart)));
    localStorage.setItem("net-mbit", `${now.toFixed(1)} ${Date.now()}`);
    return now;
  } catch {
    return undefined; // хранилище закрыто настройками браузера
  }
};
/**
 * Экономия трафика или медленная сеть — заранее ничего не качаем. «3g» Chrome ставит только по задержке ответа (от 273 мс):
 * из Ташкента до сервера сайта она 250–500 мс при десятках мегабит, и подготовка не начиналась вовсе. Поэтому в этом
 * случае решает настоящая скорость.
 */
const thrifty = () => {
  const c = (navigator as Net).connection;
  if (!c || (!c.saveData && (c.effectiveType === undefined || c.effectiveType === "4g"))) return false;
  return !!c.saveData || c.effectiveType !== "3g" || (speed() ?? 0) < FAST_MBIT;
};
/** Браузер не дал прогулке свой поток (Document-Isolation-Policy) — запускать её заранее нельзя: встала бы страница. */
let shared = false;

/**
 * Вход в 3D-прогулку вместо планшета (просьба владельца, 24.12): кадр квартиры и кнопка «Войти».
 * Сама прогулка — своя копия XONADON (scripts/copy-walk.mjs) в <iframe> на весь экран; при выходе выгружается.
 *
 * Чтобы вход был быстрым (25.12), она готовится, пока посетитель смотрит на кнопку:
 *  - компьютер, браузер с отдельным потоком для прогулки: <iframe> уже стоит невидимым и грузит первую комнату;
 *  - телефон и остальные браузеры: только тихо качаются файлы движка и первой комнаты.
 * Открыт чертёж или рендер — всё это ждёт. Сообщения между страницей и прогулкой — scripts/walk/tune.js.
 * <iframe> нельзя переносить в разметке (он перезагрузится): невидимый и открытый — один и тот же <dialog>.
 */
export default function WalkCover({ walk, projectTitle }: { walk: Walk; projectTitle: string }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  /** Имя окна — «посетитель ещё не вошёл»; задаётся один раз, при появлении <iframe>. */
  const early = useRef(false);
  /** Уже входили: после выхода память свободна, заранее готовим снова только по наведению. */
  const visited = useRef(false);
  const hot = useRef(false);

  const tell = useCallback((m: { pf: string; on?: boolean }) => frame.current?.contentWindow?.postMessage(m, location.origin), []);

  // ---- подготовка заранее
  useEffect(() => {
    const el = button.current;
    if (phase !== "idle" || !el || !walk.warm) return;
    const touch = matchMedia("(pointer: coarse)").matches;
    const html = document.documentElement;
    const stop = new AbortController();
    let seen = false;
    let timer = 0;
    let started = false;
    const covered = () => html.dataset.sheetViewer !== undefined;
    /** Файлы по одному, вторым планом; следующий ждёт, если кнопка ушла с экрана или открыт чертёж. */
    const files = async () => {
      if (started) return;
      started = true;
      await idlePause({ quiet: true });
      for (const url of walk.warm![touch ? "phone" : "pc"]) {
        while (!stop.signal.aborted && (covered() || !seen)) await new Promise((r) => setTimeout(r, 300));
        if (stop.signal.aborted) return;
        await fetch(url, { priority: "low", signal: stop.signal } as RequestInit)
          .then((r) => r.blob())
          .catch(() => {});
      }
    };
    const start = () => {
      if (covered() || stop.signal.aborted) return void (timer = window.setTimeout(start, 500));
      // Крупные файлы страницы ещё едут, и судить о скорости не по чему — спросим снова, пока кнопка на экране
      if (thrifty()) return void (timer = window.setTimeout(start, 1000));
      // Прогулка держит ~0,5 ГБ: заранее — только там, где памяти с запасом
      if (touch || shared || ((navigator as Net).deviceMemory ?? 0) < 8) return void files();
      early.current = true;
      setPhase("wait");
    };
    const io = new IntersectionObserver(
      ([e]) => {
        seen = e.intersectionRatio >= 0.5;
        clearTimeout(timer);
        if (seen && !visited.current) timer = window.setTimeout(start, LOOK_MS);
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    const hover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      hot.current = true;
      seen = true;
      clearTimeout(timer);
      start();
    };
    const leave = () => (hot.current = false);
    el.addEventListener("pointerenter", hover);
    el.addEventListener("pointerleave", leave);
    return () => {
      stop.abort();
      clearTimeout(timer);
      io.disconnect();
      el.removeEventListener("pointerenter", hover);
      el.removeEventListener("pointerleave", leave);
    };
  }, [phase, walk.warm]);

  // ---- разговор с прогулкой, пока она ждёт
  useEffect(() => {
    if (phase !== "wait") return;
    const html = document.documentElement;
    let live = true;
    const covered = () => html.dataset.sheetViewer !== undefined;
    const onMessage = async (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== location.origin) return;
      if (e.data?.pf === "shared") {
        shared = true;
        return setPhase("idle");
      }
      if (e.data?.pf !== "may") return;
      // Программы видеокарты и картинки прогулки собираются в общем процессе видеокарты — не посреди анимации страницы
      do await idlePause(hot.current ? { calm: true } : { quiet: true });
      while (live && covered());
      if (live) tell({ pf: "go" });
    };
    const mo = new MutationObserver(() => tell({ pf: "hold", on: covered() }));
    mo.observe(html, { attributes: true, attributeFilter: ["data-sheet-viewer"] });
    window.addEventListener("message", onMessage);
    let left = 0;
    let seen = true;
    const check = () => {
      clearTimeout(left);
      if (!seen || document.hidden) left = window.setTimeout(() => setPhase("idle"), LEFT_MS);
    };
    const io = new IntersectionObserver(([e]) => ((seen = e.isIntersecting), check()));
    if (button.current) io.observe(button.current);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      mo.disconnect();
      io.disconnect();
      clearTimeout(left);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("message", onMessage);
    };
  }, [phase, tell]);

  // ---- вход и выход
  useLayoutEffect(() => {
    const dlg = dialog.current;
    if (phase !== "open" || !dlg) return;
    visited.current = true;
    const uncover = coverPage(dlg);
    dlg.showModal();
    if (early.current) tell({ pf: "enter" });
    frame.current?.focus();
    // 3D-макет страницы на это время замирает (ProjectModel) — как под просмотром листов
    document.documentElement.dataset.sheetViewer = "";
    return () => {
      delete document.documentElement.dataset.sheetViewer;
      uncover();
    };
  }, [phase, tell]);
  const enter = () => {
    if (phase === "idle") early.current = false;
    setPhase("open");
  };
  const close = useCallback(() => dialog.current?.close(), []);

  return (
    <>
      <button ref={button} type="button" className={`${styles.cover} rise`} onClick={enter} aria-label={`${walk.title}: ${projectTitle} — войти`}>
        <Image src={walk.cover} alt="" fill sizes="(max-width: 1000px) 100vw, 1000px" />
        <span className={styles.shade} aria-hidden="true" />
        <span className={styles.text}>
          <span className={styles.title}>{walk.title}</span>
          <span className={styles.sub}>{walk.rooms}</span>
          <span className={styles.enter}>Войти</span>
        </span>
      </button>
      {phase !== "idle" &&
        createPortal(
          <dialog ref={dialog} className={`${styles.dialog} ${phase === "wait" ? styles.wait : ""}`} inert={phase === "wait"} onClose={() => setPhase("idle")} aria-label={walk.title}>
            <iframe
              ref={frame}
              name={early.current ? "pf-wait" : undefined}
              src={walk.href}
              title={`${walk.title} — ${projectTitle}`}
              className={styles.frame}
              // Весь экран разрешает allowFullScreen (его понимает и Safari); вместе с fullscreen в allow Chrome пишет предупреждение
              allow="gyroscope; accelerometer"
              allowFullScreen
            />
            <button type="button" className={styles.close} onClick={close}>
              <span aria-hidden="true">←</span> Выйти
            </button>
          </dialog>,
          document.body,
        )}
    </>
  );
}
