"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Walk } from "@/lib/types";
import styles from "./WalkCover.module.css";

/**
 * Вход в 3D-прогулку вместо планшета (просьба владельца, 24.12): кадр квартиры и кнопка «Войти».
 * Сама прогулка (своя копия XONADON, scripts/copy-walk.mjs) грузится только по нажатию —
 * на весь экран в <dialog>, при закрытии выгружается.
 */
export default function WalkCover({ walk, projectTitle }: { walk: Walk; projectTitle: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.showModal();
    // 3D-макет страницы на это время замирает (ProjectModel) — как под просмотром листов
    document.documentElement.dataset.sheetViewer = "";
    return () => {
      delete document.documentElement.dataset.sheetViewer;
    };
  }, [open]);
  const close = useCallback(() => ref.current?.close(), []);

  return (
    <>
      <button type="button" className={`${styles.cover} rise`} onClick={() => setOpen(true)} aria-label={`${walk.title}: ${projectTitle} — войти`}>
        <Image src={walk.cover} alt="" fill sizes="(max-width: 1000px) 100vw, 1000px" />
        <span className={styles.shade} aria-hidden="true" />
        <span className={styles.text}>
          <span className={styles.title}>{walk.title}</span>
          <span className={styles.sub}>{walk.rooms}</span>
          <span className={styles.enter}>Войти</span>
        </span>
      </button>
      {open && (
        <dialog ref={ref} className={styles.dialog} onClose={() => setOpen(false)} aria-label={walk.title}>
          <iframe src={walk.href} title={`${walk.title} — ${projectTitle}`} className={styles.frame} allow="fullscreen; gyroscope; accelerometer" allowFullScreen />
          <button type="button" className={styles.close} onClick={close}>
            <span aria-hidden="true">←</span> Выйти
          </button>
        </dialog>
      )}
    </>
  );
}
