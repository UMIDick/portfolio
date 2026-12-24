import type { Resume as ResumeData } from "@/lib/types";
import ToolCards from "./ToolCards";
import Stagger from "./Stagger";
import Cta from "./Cta";
import styles from "./Resume.module.css";

/** Шкала языка: шесть ступеней A1…C2, родной — полная. */
const LANG: Record<string, number> = { A1: 17, A2: 33, B1: 50, B2: 67, C1: 83, C2: 100 };

/** Круглый значок на верхней кромке блока. */
function Icon({ children }: { children: React.ReactNode }) {
  return (
    <span className={styles.icon} aria-hidden="true">
      <svg viewBox="0 0 24 24">{children}</svg>
    </span>
  );
}

/** warm — копия «вхолостую» для прогрева видеокарты (GpuWarmup): без id и без участия в перелистывании. */
export default function Resume({ resume, warm = false }: { resume: ResumeData; warm?: boolean }) {
  return (
    <section
      id={warm ? undefined : "resume"}
      className={`${styles.section} page`}
      aria-labelledby={warm ? undefined : "resume-title"}
      data-screen={warm ? undefined : ""}
      data-fit={warm ? undefined : ""}
    >
      <Stagger className={styles.reveal} once={warm ? undefined : "resume"}>
        {/* Шапка: имя | Резюме — по центру, «выскакивает» первой. */}
        <div className={styles.head}>
          <div className={styles.title}>
            <h1 id={warm ? undefined : "resume-title"} className="h1">
              {resume.name}
            </h1>
            <span className={styles.bar} aria-hidden="true" />
            <div className="kicker">Резюме</div>
          </div>
          <p className="lead">{resume.tagline}</p>
        </div>

        <div className={styles.grid} data-vt-part="resume">
          <div className={styles.col}>
            <Icon>
              <path d="M2 9.5 12 5l10 4.5L12 14 2 9.5Z" />
              <path d="M6 11.5V16c0 1.2 2.7 2.5 6 2.500s6-1.3 6-2.500v-4.500M22 9.500V15" />
            </Icon>
            <h2 className={styles.blockTitle}>Образование</h2>
            <div className={styles.body}>
              <p className={styles.item}>{resume.education.degree}</p>
              <p className={styles.sub}>{resume.education.university}</p>
              {resume.education.gpa && <p className={styles.gpa}>{resume.education.gpa}</p>}
            </div>
          </div>

          <div className={styles.col}>
            <Icon>
              <path d="M4 20V8l8-4 8 4v12M2.5 20h19M9 20v-5h6v5M8.5 11h.01M12 11h.01M15.5 11h.01" />
            </Icon>
            <h2 className={styles.blockTitle}>Опыт</h2>
            <div className={styles.body}>
              {resume.experience.map((e) => (
                <div key={e.role + e.company} className={styles.job}>
                  <p className={styles.item}>{e.role}</p>
                  <p className={styles.sub}>{e.company}</p>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.col}>
            <Icon>
              <circle cx="12" cy="12" r="8.5" />
              <path d="M3.5 12h17M12 3.500c2.6 2.4 3.8 5.3 3.8 8.500s-1.2 6.1-3.8 8.500c-2.6-2.4-3.8-5.3-3.8-8.500s1.2-6.1 3.8-8.500Z" />
            </Icon>
            <h2 className={styles.blockTitle}>Языки</h2>
            <div className={styles.body}>
              <ul className={styles.langs}>
                {resume.languages.map((l) => (
                  <li key={l.name}>
                    <span>{l.name}</span>
                    <span className={styles.level}>{l.level}</span>
                    <span className={styles.scale} aria-hidden="true">
                      <span style={{ width: `${LANG[l.level] ?? 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Заголовок выскакивает через секунду после трёх блоков, затем карточки.
            Анимируется только он, не обёртка: анимируемая обёртка над стеклянными
            карточками даёт в Chromium светлые полосы от backdrop-filter. */}
        <div className={styles.tools} data-vt-part="resume">
          <h2 className={`${styles.label} ${styles.toolsLabel}`}>Навыки работы в программах</h2>
          <ToolCards tools={resume.tools} />
          {resume.toolsNote && <p className={styles.muted}>{resume.toolsNote}</p>}
        </div>

        {/* Кнопка к следующему экрану — общая на главной (NextCta); здесь только в копии
            для прогрева видеокарты: размытие под кнопкой — свой шейдер. */}
        {warm && <Cta href="#projects" label="Проекты" delay="var(--cards-done)" />}
      </Stagger>
    </section>
  );
}
