import Image from "next/image";
import type { ReactNode } from "react";
import type { CaseCompare, CaseFigure, CaseImage, Project, ProjectCase } from "@/lib/types";
import type { ViewerItem } from "./SheetViewer";
import BeforeAfter from "./BeforeAfter";
import CaseZoom from "./CaseZoom";
import CountUp from "./CountUp";
import NeighbourCascade from "./NeighbourCascade";
import { PageSheet, ProjectIcon } from "./SheetTransition";
import styles from "./CasePage.module.css";

/** Ширина колонки контента (container 1160 − поля), по ней считаются sizes у next/image. */
const CONTENT = 1100;

/** Числа с разрядами не переносятся по пробелу: «8 101», «48 808». */
const nb = (s: string) => s.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0");

const isCompare = (f: CaseFigure): f is CaseCompare => "before" in f;
const ratioOf = (f: CaseFigure) => (isCompare(f) ? f.after.width / f.after.height : f.width / f.height);
const css = (vars: Record<string, string | number>) => vars as React.CSSProperties;

const STORY: { key: "context" | "challenge" | "did"; label: string }[] = [
  { key: "context", label: "Контекст" },
  { key: "challenge", label: "Трудность" },
  { key: "did", label: "Что сделал" },
];

interface Props {
  project: Project & { case: ProjectCase };
  /** Шапка страницы проекта (← Портфолио, соседние проекты) — общая с проектами-листами. */
  header: ReactNode;
  /** Переходы к соседним проектам внизу. */
  footer: ReactNode;
  /** Доски проекта А3 (лента SheetGallery в стеклянной панели) — в конце кейса, перед соседями. */
  boards?: ReactNode;
  /** Подпись к доскам, например «7 досок А3» — над лентой и в ссылке из шапки. */
  boardsLabel?: string;
}

/**
 * Страница-кейс (лонгрид): герой-кадр с заголовком → мета → ключевые цифры → главы
 * «контекст / трудность / что сделал / результат» с рядами кадров и «до / после» →
 * объём работ и хронология → чему научился → доски проекта А3 (лента, как у листов) → соседние проекты.
 * Один шаблон на все кейсы — всё содержимое в `content/cases/<slug>.json`.
 */
export default function CasePage({ project, header, footer, boards, boardsLabel }: Props) {
  const c = project.case;

  // Номера кадров для увеличения — по порядку на странице (герой, главы, объём работ)
  const zoom = new Map<CaseImage, number>();
  const viewer: ViewerItem[] = [];
  const add = (img: CaseImage) => {
    zoom.set(img, viewer.length);
    viewer.push({ key: viewer.length, src: img.src, width: img.width, height: img.height, title: img.caption, alt: img.caption });
  };
  add(c.hero);
  const rowsOnPage = [...c.chapters.flatMap((ch) => ch.rows), ...(c.scope?.rows ?? [])];
  rowsOnPage.flat().forEach((f) => !isCompare(f) && add(f));

  const palette = css({ "--p-bg": project.palette.bg, "--p-ink": project.palette.ink });
  let chapterNo = 0;

  return (
    <PageSheet kind="project">
      <main className={styles.page} style={palette} data-case>
        {header}

        <section className={`${styles.hero} container`} data-cascade-item style={css({ "--ci": 1 })}>
          <div className={styles.heroText}>
            <div className={styles.heroKicker}>
              <ProjectIcon slug={project.slug}>
                <div className={styles.icon}>
                  <Image src={project.icon.dark} alt="" fill priority sizes="96px" />
                </div>
              </ProjectIcon>
              <div className="kicker">{c.kicker}</div>
            </div>
            <h1 className="h1">{project.title}</h1>
            <p className={styles.kind}>{project.kind}</p>
            <p className={styles.lead}>{nb(c.lead)}</p>
            {boards && (
              <a href="#boards" className={styles.toBoards}>
                Доски проекта{boardsLabel ? ` · ${boardsLabel}` : ""} <span aria-hidden="true">↓</span>
              </a>
            )}
          </div>
          <figure className={styles.heroFigure} style={css({ "--r": c.hero.width / c.hero.height })}>
            <button type="button" className={styles.zoom} data-zoom={zoom.get(c.hero)} aria-label={`Открыть кадр: ${c.hero.caption}`}>
              <Image
                src={c.hero.src}
                alt={c.hero.caption}
                width={c.hero.width}
                height={c.hero.height}
                priority
                sizes="(max-width: 760px) 90vw, 620px"
              />
            </button>
            <figcaption>{nb(c.hero.caption)}</figcaption>
          </figure>
        </section>

        <section className={`${styles.metaWrap} container`} aria-label="О проекте" data-cascade-item style={css({ "--ci": 2 })}>
          <dl className={styles.meta}>
            {c.meta.map((m) => (
              <div key={m.label}>
                <dt>{m.label}</dt>
                <dd>{nb(m.value)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={`${styles.numbersWrap} container`} aria-label="Ключевые цифры" data-cascade-item style={css({ "--ci": 3 })}>
          <div className={styles.numbers}>
            {c.numbers.map((n, i) => (
              <div key={n.label} className={`${styles.num} rise`} style={css({ "--i": i })}>
                <CountUp value={n.value} className={styles.numValue} />
                <span className={styles.numLabel}>{n.label}</span>
              </div>
            ))}
          </div>
        </section>

        <div className={`${styles.chapters} container`}>
          {c.chapters.map((ch, i) => {
            const no = ch.label ?? String(++chapterNo).padStart(2, "0");
            const id = `chapter-${i + 1}`;
            return (
              <section key={id} className={styles.chapter} aria-labelledby={id}>
                <header className={`${styles.chapterHead} rise`}>
                  <span className={styles.chapterNo} data-label={ch.label ? "" : undefined}>
                    {no}
                  </span>
                  <h2 id={id} className={styles.chapterTitle}>
                    {nb(ch.title)}
                  </h2>
                </header>
                <div className={`${styles.chapterBody} rise`}>
                  <div className={styles.story}>
                    {STORY.filter((s) => ch[s.key]).map((s) => (
                      <p key={s.key}>
                        <span className={styles.tag}>{s.label}</span>
                        {nb(ch[s.key]!)}
                      </p>
                    ))}
                    {ch.text && <p className={styles.plain}>{nb(ch.text)}</p>}
                  </div>
                  {ch.result && (
                    <aside className={styles.result}>
                      <span className={styles.tag}>Результат</span>
                      <p>{nb(ch.result)}</p>
                    </aside>
                  )}
                </div>
                <Rows rows={ch.rows} zoom={zoom} />
              </section>
            );
          })}
        </div>

        {(c.scope || c.timeline) && (
          <section className={`${styles.facts} container`} aria-label="Объём работ и хронология">
            <div className={styles.factsGrid}>
              {c.scope && (
                <div className={`${styles.panel} rise`}>
                  <h2 className={styles.panelTitle}>Объём работ</h2>
                  <ul className={styles.scope}>
                    {c.scope.items.map((s) => (
                      <li key={s}>{nb(s)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {c.timeline && (
                <div className={`${styles.panel} rise`}>
                  <h2 className={styles.panelTitle}>Хронология · 2026</h2>
                  <dl className={styles.timeline}>
                    {c.timeline.map((t) => (
                      <div key={t.when}>
                        <dt>{t.when}</dt>
                        <dd>{nb(t.what)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
            {c.scope?.rows && <Rows rows={c.scope.rows} zoom={zoom} />}
          </section>
        )}

        <section className={`${styles.lessonsWrap} container`} aria-labelledby="lessons">
          <h2 id="lessons" className={`${styles.sectionTitle} rise`}>
            Чему научился
          </h2>
          <ol className={styles.lessons}>
            {c.lessons.map((l, i) => (
              <li key={l.title} className={`${styles.lesson} rise`} style={css({ "--i": i })}>
                <span className={styles.lessonNo}>{i + 1}</span>
                <h3>{l.title}</h3>
                <p>{nb(l.text)}</p>
              </li>
            ))}
          </ol>
          {c.note && <p className={styles.note}>{c.note}</p>}
        </section>

        {boards && (
          <section id="boards" className={`${styles.boardsWrap} container`} aria-labelledby="boards-title">
            <header className={`${styles.boardsHead} rise`}>
              <h2 id="boards-title" className={styles.sectionTitle}>
                Доски проекта
              </h2>
              {boardsLabel && <span className={styles.boardsCount}>{boardsLabel}</span>}
            </header>
            {boards}
          </section>
        )}

        <div className={`${styles.footer} container`}>{footer}</div>

        <CaseZoom items={viewer} projectTitle={project.title} />
        <NeighbourCascade />
      </main>
    </PageSheet>
  );
}

/** Ряды кадров: в ряду кадры одной высоты и вместе занимают всю ширину (доли — по пропорциям). */
function Rows({ rows, zoom }: { rows: CaseFigure[][]; zoom: Map<CaseImage, number> }) {
  return (
    <div className={styles.rows}>
      {rows.map((row, r) => {
        const ratios = row.map(ratioOf);
        const sum = ratios.reduce((a, b) => a + b, 0);
        const narrow = row.length === 1 && row[0].narrow;
        return (
          <div key={r} className={`${styles.row} rise`} data-narrow={narrow || undefined} style={css({ "--sum": sum })}>
            {row.map((f, k) => {
              const share = Math.round((CONTENT * ratios[k]) / sum);
              const sizes = `(max-width: 760px) 100vw, ${narrow ? Math.min(share, 720) : share}px`;
              return (
                <figure key={k} className={styles.fig} style={css({ "--r": ratios[k], flexGrow: ratios[k] })}>
                  {isCompare(f) ? (
                    <BeforeAfter before={f.before} after={f.after} sizes={sizes} />
                  ) : (
                    <button type="button" className={styles.zoom} data-zoom={zoom.get(f)} aria-label={`Открыть кадр: ${f.caption}`}>
                      <Image src={f.src} alt={f.caption} width={f.width} height={f.height} sizes={sizes} />
                    </button>
                  )}
                  <figcaption>{nb(f.caption)}</figcaption>
                </figure>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
