import Intro from "@/components/Intro";
import Resume from "@/components/Resume";
import ProjectCards from "@/components/ProjectCards";
import Contacts from "@/components/Contacts";
import NextCta from "@/components/NextCta";
import GpuWarmup from "@/components/GpuWarmup";
import { PageSheet } from "@/components/SheetTransition";
import { asset } from "@/lib/asset";
import { getProjects, getSite } from "@/lib/content";
import { EAGER_SLIDES } from "@/lib/sheet-image";
import type { Project } from "@/lib/types";

/** Проект для прогрева видеокарты: вместо листов и планшета — одна лёгкая картинка (размытый лист, 27 КБ,
    тот же JPEG 4:2:0). Программам видеокарты важен вид картинки, а не содержание, — настоящие листы
    весили на обложке 1,1 МБ. */
function warmProject(p: Project): Project {
  const pic = { src: asset("/warm/sheet.jpg"), width: 2000, height: 1415 };
  return { ...p, cover: p.cover && pic, sheets: p.sheets.slice(0, EAGER_SLIDES + 1).map((s) => ({ ...s, ...pic })), renders: [] };
}

export default async function HomePage() {
  const [site, projects] = await Promise.all([getSite(), getProjects()]);
  // Карточки на главной — в своём порядке (projectsIntro.order), соседи на страницах проектов — по projects.json
  const order = site.projectsIntro.order ?? [];
  const rank = (slug: string) => (order.includes(slug) ? order.indexOf(slug) : order.length);
  const cards = [...projects].sort((a, b) => rank(a.slug) - rank(b.slug));

  return (
    <PageSheet kind="home">
      <Intro />
      <main className="container" data-home>
        <Resume resume={site.resume} />
        <ProjectCards
          projects={cards}
          heading={site.projectsIntro.heading}
          lead={site.projectsIntro.lead}
        />
        <Contacts contacts={site.contacts} year={site.year} name={site.resume.name} />
      </main>
      {/* Кнопка со стрелкой к следующему экрану — одна на все разделы, при перелистывании не пропадает */}
      <NextCta labels={{ projects: "Проекты", contacts: "Связь" }} />
      {/* Шейдеры эффектов перехода компилируются заранее, в простое, — первый переход без рывков */}
      <GpuWarmup
        project={warmProject(projects[0])}
        lockedSheets={projects.find((p) => p.underConstruction)?.sheets.slice(0, 2)}
        resume={<Resume resume={site.resume} warm />}
        projects={
          <ProjectCards projects={cards} heading={site.projectsIntro.heading} lead={site.projectsIntro.lead} warm />
        }
      />
    </PageSheet>
  );
}
