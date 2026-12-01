"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ViewerItem } from "./SheetViewer";

/* Тот же отдельный чанк полноэкранного просмотра, что у листов и обложки проекта. */
const SheetViewer = dynamic(() => import("./SheetViewer"), { ssr: false });

/**
 * Увеличение кадров кейса по нажатию: кадры на странице — кнопки `[data-zoom="N"]`
 * (серверная разметка), а просмотр один на страницу и листает все кадры по порядку
 * (стрелки, свайп, колесо — приближение). Кадр перелетает из своего места на странице.
 */
export default function CaseZoom({ items, projectTitle }: { items: ViewerItem[]; projectTitle: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  // Просмотр монтируется при первом открытии и дальше остаётся (анимация закрытия)
  const [everOpened, setEverOpened] = useState(false);

  useEffect(() => {
    const root = ref.current?.closest("main");
    if (!root) return;
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest<HTMLElement>("[data-zoom]");
      if (!btn || !root.contains(btn)) return;
      const i = Number(btn.dataset.zoom);
      if (!Number.isInteger(i) || !items[i]) return;
      e.preventDefault();
      setEverOpened(true);
      setIndex(i);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [items]);

  const origin = useCallback(
    (i: number) => ref.current?.closest("main")?.querySelector<HTMLElement>(`[data-zoom="${i}"]`) ?? null,
    [],
  );
  const close = useCallback(() => setIndex(null), []);

  return (
    <span ref={ref} hidden={!everOpened}>
      {everOpened && (
        <SheetViewer
          items={items}
          index={index}
          onIndexChange={setIndex}
          onClose={close}
          projectTitle={projectTitle}
          origin={origin}
        />
      )}
    </span>
  );
}
