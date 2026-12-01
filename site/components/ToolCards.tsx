"use client";

import { useState } from "react";
import Image from "next/image";
import type { Tool } from "@/lib/types";
import styles from "./ToolCards.module.css";

type Mark = {
  /** Монограмма-заменитель, если файла логотипа ещё нет. */
  mark: string;
  /** Акцентный цвет бренда: точки уровня и подсветка карточки. */
  color: string;
  icon?: string;
  /** Логотип сам является плиткой с фоном (Adobe, Enscape, D5) — без подложки. */
  solid?: boolean;
  /** Свой цвет подложки — для тёмных логотипов, которым нужен светлый фон. */
  plate?: string;
};

/**
 * Логотипы лежат в `public/icons/tools/`: официальные файлы, обрезанные до
 * иконки. Чтобы добавить программу, достаточно строки здесь и SVG в той папке;
 * пропорции логотипа сохраняются (`object-fit: contain`), растяжения нет.
 */
const MARKS: Record<string, Mark> = {
  autocad: { mark: "A", color: "#e51050", icon: "/icons/tools/autocad.svg" },
  revit: { mark: "R", color: "#1a6afe", icon: "/icons/tools/revit.svg" },
  "3dsmax": { mark: "3", color: "#39a5cc", icon: "/icons/tools/3dsmax.svg" },
  enscape: { mark: "E", color: "#f7941d", icon: "/icons/tools/enscape.svg", solid: true },
  lumion: { mark: "L", color: "#b8d6ed", icon: "/icons/tools/lumion.svg", plate: "#eeeff1" },
  d5: { mark: "D5", color: "#8a3cff", icon: "/icons/tools/d5.svg", solid: true },
  photoshop: { mark: "Ps", color: "#31a8ff", icon: "/icons/tools/photoshop.svg", solid: true },
  illustrator: { mark: "Ai", color: "#ff9a00", icon: "/icons/tools/illustrator.svg", solid: true },
  sketchup: { mark: "Su", color: "#d6453c" },
  archicad: { mark: "Ac", color: "#2f9e6b" },
};

const LEVELS = 5;

/** «Revit 2026», «3ds Max + Corona» — логотип по началу названия (версия и связка в конце не мешают). */
function markFor(name: string): Mark {
  const key = name.toLowerCase().replace(/[\s.-]/g, "");
  const hit = MARKS[key] ?? Object.entries(MARKS).find(([k]) => key.startsWith(k))?.[1];
  return hit ?? { mark: name.slice(0, 2), color: "var(--color-accent-400)" };
}

export default function ToolCards({ tools }: { tools: Tool[] }) {
  /* Раскрытая карточка (одна за раз) — у которой есть описание. */
  const [open, setOpen] = useState<string | null>(null);

  return (
    <ul className={styles.grid}>
      {tools.map((t, i) => {
        const { mark, color, icon, solid, plate } = markFor(t.name);
        const expandable = Boolean(t.description);
        const isOpen = open === t.name;
        const toggle = () => setOpen(isOpen ? null : t.name);
        return (
          <li
            key={t.name}
            className={`${styles.card} ${expandable ? styles.expandable : ""}`}
            style={{ "--brand": color, "--plate": plate, "--i": i } as React.CSSProperties}
            data-open={isOpen || undefined}
            role={expandable ? "button" : undefined}
            tabIndex={expandable ? 0 : undefined}
            aria-expanded={expandable ? isOpen : undefined}
            onClick={expandable ? toggle : undefined}
            onKeyDown={
              expandable
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle();
                    }
                  }
                : undefined
            }
          >
            {icon ? (
              <span
                className={`${styles.logo} ${solid ? styles.solid : ""} ${plate ? styles.plated : ""}`}
              >
                <Image src={icon} alt="" width={48} height={48} aria-hidden="true" />
              </span>
            ) : (
              <span className={`${styles.logo} ${styles.mark}`} aria-hidden="true">
                {mark}
              </span>
            )}
            <span className={styles.name}>
              {t.name}
              {expandable && (
                <svg className={styles.chevron} viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            <span className={styles.dots} role="img" aria-label={`уровень ${t.level} из ${LEVELS}`}>
              {Array.from({ length: LEVELS }, (_, d) => (
                <span
                  key={d}
                  className={d < t.level ? styles.dotOn : styles.dot}
                  style={{ "--d": d } as React.CSSProperties}
                />
              ))}
            </span>
            {expandable && (
              <span className={styles.more}>
                <span className={styles.moreInner}>
                  <span className={styles.panel}>{t.description}</span>
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
