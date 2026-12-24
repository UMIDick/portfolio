import type { CSSProperties } from "react";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import type { Project } from "@/lib/types";
import { CAROUSEL_SIZES, EAGER_SLIDES, isUnoptimized } from "@/lib/sheet-image";
import Stagger from "./Stagger";
import ModelPreload from "./ModelPreload";
import ProjectOrbit from "./ProjectOrbit";
import { NAV, ProjectIcon } from "./SheetTransition";
import styles from "./ProjectCards.module.css";

interface Props {
  projects: Project[];
  heading: string;
  lead?: string;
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

export default function ProjectCards({ projects, heading, lead, warm = false }: Props) {
  // До трёх проектов — один ряд, карточки крупнее (см. .grid[data-row])
  const row = projects.length <= 3 ? "" : undefined;
  const icons = (p: Project) => (
    <div className={styles.icon}>
      <Image src={p.icon.dark} alt="" fill sizes="(max-width: 700px) 100vw, 360px" />
      <Image src={p.icon.light} alt="" fill sizes="(max-width: 700px) 100vw, 360px" className={styles.light} />
    </div>
  );
  if (warm)
    return (
      <section className={`${styles.section} page`}>
        <Stagger className={styles.reveal} busyMs={5800}>
          <div className={styles.head}>
            <div className={styles.title}>
              <h2 className="h2">{heading}</h2>
              <span className={styles.bar} aria-hidden="true" />
              <div className="kicker">Проекты</div>
            </div>
            {lead && <p className="lead">{lead}</p>}
          </div>
          <div className={styles.grid} data-row={row}>
            {projects.map((p) => (
              <div key={p.slug} className={styles.card}>
                {icons(p)}
              </div>
            ))}
          </div>
        </Stagger>
      </section>
    );

  return (
    <section id="projects" className={`${styles.section} page`} aria-labelledby="projects-title" data-screen>
      {/* busyMs: шапка 0,8 с + карточки до 5,5 с — фоновая подготовка в каскад не попадает */}
      <Stagger className={styles.reveal} skipAfter="proj-close" once="projects" busyMs={5800}>
        {/* Шапка: заголовок | Проекты — по центру, «выскакивает» первой, как в резюме. */}
        <div className={styles.head}>
          <div className={styles.title}>
            <h2 id="projects-title" className="h2">
              {heading}
            </h2>
            <span className={styles.bar} aria-hidden="true" />
            <div className="kicker">Проекты</div>
          </div>
          {lead && <p className="lead">{lead}</p>}
        </div>

        {/* «Олимпийские кольца»: три сверху, две снизу в промежутках. Карточки выходят в центре
            раскладки и разъезжаются по местам: верхние крайние, нижние, верхняя средняя последней
            (см. ProjectCards.module.css). */}
        <div className={styles.grid} data-row={row}>
          {projects.map((p) => (
            <Link
              key={p.slug}
              href={`/projects/${p.slug}`}
              transitionTypes={NAV.open}
              data-nav="proj-open"
              className={styles.card}
              aria-label={p.title}
              style={{ "--cap-ink": p.palette.ink } as CSSProperties}
            >
              <ProjectIcon slug={p.slug}>{icons(p)}</ProjectIcon>
              {/* Подписи 3D-макета (ProjectOrbit): название — там же, где на значке */}
              <span className={styles.cap} aria-hidden="true">
                <span>{p.title}</span>
              </span>
            </Link>
          ))}
          {/* Один WebGL-холст на все карточки: 3D-макеты вместо плоских значков (≤760 px — значки) */}
          <ProjectOrbit models={projects.map(({ slug, icon, palette }) => ({ slug, icon: icon.dark, ink: palette.ink, bg: palette.bg }))} />
        </div>

        {/* 3D-макеты и первые листы проектов готовятся заранее — переход к проекту без задержек */}
        <ModelPreload models={projects.map(preloadSource)} />
      </Stagger>
    </section>
  );
}
