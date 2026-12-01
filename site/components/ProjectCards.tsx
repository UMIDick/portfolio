import type { CSSProperties, ReactNode } from "react";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import type { Project, ProjectGroup } from "@/lib/types";
import { CAROUSEL_SIZES, EAGER_SLIDES, isUnoptimized } from "@/lib/sheet-image";
import Stagger from "./Stagger";
import ModelPreload from "./ModelPreload";
import { NAV, ProjectIcon } from "./SheetTransition";
import styles from "./ProjectCards.module.css";

interface Props {
  projects: Project[];
  heading: string;
  lead: string;
  /** Группы карточек («Проектирование», «Интерьер») — в этом порядке; проект попадает по полю `group`. */
  groups?: ProjectGroup[];
  /** Копия «вхолостую» для прогрева видеокарты (GpuWarmup): без id, ссылок, имён перехода и подготовки макетов. */
  warm?: boolean;
}

/** Что готовить заранее для страницы проекта: 3D-макет и первые листы карусели. */
function preloadSource(p: Project) {
  return {
    slug: p.slug,
    icon: p.icon.dark,
    ink: p.palette.ink,
    bg: p.palette.bg,
    // Те же адреса, что запросит карусель (next/image), — тогда сработает кэш
    sheets: p.sheets.slice(0, EAGER_SLIDES).map((s) => {
      const { props } = getImageProps({
        src: s.src,
        alt: "",
        width: s.width,
        height: s.height,
        sizes: CAROUSEL_SIZES,
        unoptimized: isUnoptimized(s.src),
      });
      return { src: props.src, srcSet: props.srcSet, sizes: props.sizes, ratio: s.height / s.width };
    }),
  };
}

/** Шаг между карточками в каскаде, с; длительность «выезда» одной карточки, с; шапка, с. */
const STEP = 1.4;
const ARRIVE = 1.7;
const HEAD = 0.8;

/**
 * Раскладка по группам и порядок появления. Каждая карточка «выскакивает» в центре своей группы
 * и уезжает на место: --from — сдвиг от места до центра группы в ширинах карточки (+ зазор).
 * Сначала крайние (левая, потом правая), центральная — последней; группы — по очереди.
 */
function layout(projects: Project[], groups: ProjectGroup[] | undefined) {
  const known = new Set((groups ?? []).map((g) => g.id));
  const rows = [
    ...(groups ?? []).map((g) => ({ id: g.id, title: g.title as string | undefined, items: projects.filter((p) => p.group === g.id) })),
    { id: "rest", title: undefined, items: projects.filter((p) => !p.group || !known.has(p.group)) },
  ].filter((g) => g.items.length > 0);

  let seq = 0;
  return rows.map((g) => {
    const n = g.items.length;
    const shift = (j: number) => (n - 1) / 2 - j;
    const order = g.items.map((_, j) => j).sort((a, b) => Math.abs(shift(b)) - Math.abs(shift(a)) || a - b);
    const delays = new Map(order.map((j) => [j, HEAD + STEP * seq++]));
    const first = Math.min(...delays.values());
    return {
      ...g,
      style: { "--n": n, "--group-delay": `${first}s` } as CSSProperties,
      cards: g.items.map((p, j) => ({
        p,
        style: { "--from": `calc(${shift(j)} * (100% + var(--gap)))`, "--delay": `${delays.get(j)}s` } as CSSProperties,
      })),
    };
  });
}

export default function ProjectCards({ projects, heading, lead, groups, warm = false }: Props) {
  const rows = layout(projects, groups);
  // Каскад занят до конца выезда последней карточки (+ запас) — фоновая подготовка его не трогает
  const busyMs = Math.round((HEAD + STEP * Math.max(0, projects.length - 1) + ARRIVE) * 1000) + 300;
  const grouped = (card: (p: Project, style: CSSProperties) => ReactNode) => (
    <div className={styles.groups}>
      {rows.map((g) => (
        <div key={g.id} className={styles.group} style={g.style}>
          {g.title && <h3 className={styles.groupLabel}>{g.title}</h3>}
          <div className={styles.grid}>{g.cards.map(({ p, style }) => card(p, style))}</div>
        </div>
      ))}
    </div>
  );
  const icons = (p: Project) => (
    <div className={styles.icon}>
      <Image src={p.icon.dark} alt="" fill sizes="(max-width: 700px) 100vw, 360px" />
      <Image src={p.icon.light} alt="" fill sizes="(max-width: 700px) 100vw, 360px" className={styles.light} />
    </div>
  );
  if (warm)
    return (
      <section className={`${styles.section} page`}>
        <Stagger className={styles.reveal} busyMs={busyMs}>
          <div className={styles.head}>
            <div className={styles.title}>
              <h2 className="h2">{heading}</h2>
              <span className={styles.bar} aria-hidden="true" />
              <div className="kicker">Проекты</div>
            </div>
            <p className="lead">{lead}</p>
          </div>
          {grouped((p, style) => (
            <div key={p.slug} className={styles.card} style={style}>
              {icons(p)}
            </div>
          ))}
        </Stagger>
      </section>
    );

  return (
    <section id="projects" className={`${styles.section} page`} aria-labelledby="projects-title" data-screen>
      {/* busyMs: шапка 0,8 с + карточки по очереди — фоновая подготовка в каскад не попадает */}
      <Stagger className={styles.reveal} skipAfter="proj-close" once="projects" busyMs={busyMs}>
        {/* Шапка: заголовок | Проекты — по центру, «выскакивает» первой, как в резюме. */}
        <div className={styles.head}>
          <div className={styles.title}>
            <h2 id="projects-title" className="h2">
              {heading}
            </h2>
            <span className={styles.bar} aria-hidden="true" />
            <div className="kicker">Проекты</div>
          </div>
          <p className="lead">{lead}</p>
        </div>

        {/* Группы «Проектирование» и «Интерьер»: в каждой карточки выходят по центру группы
            и разъезжаются по местам (порядок и сдвиги — layout(), анимация — ProjectCards.module.css). */}
        {grouped((p, style) => (
          <Link
            key={p.slug}
            href={`/projects/${p.slug}`}
            transitionTypes={NAV.open}
            data-nav="proj-open"
            className={styles.card}
            style={style}
            aria-label={p.title}
          >
            <ProjectIcon slug={p.slug}>{icons(p)}</ProjectIcon>
          </Link>
        ))}

        {/* 3D-макеты и первые листы проектов готовятся заранее — переход к проекту без задержек
            (у кейсов-лонгридов макета и ленты листов нет) */}
        <ModelPreload models={projects.filter((p) => !p.case).map(preloadSource)} />
      </Stagger>
    </section>
  );
}
