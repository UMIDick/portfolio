import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Project, ProjectCase, Sheet, Site } from "./types";

/**
 * Единственная точка доступа к контенту.
 *
 * Сейчас читает JSON из `content/`. Когда появится админка и БД, достаточно
 * заменить реализацию этих функций — страницы и компоненты остаются как есть.
 * Функции async именно поэтому: в будущем здесь будут запросы к базе/API.
 */

const CONTENT_DIR = path.join(process.cwd(), "content");

async function readJson<T>(file: string): Promise<T> {
  const raw = await fs.readFile(path.join(CONTENT_DIR, file), "utf8");
  return JSON.parse(raw) as T;
}

export async function getSite(): Promise<Site> {
  return readJson<Site>("site.json");
}

type ProjectRecord = Omit<Project, "sheets" | "case">;

async function readSheets(slug: string): Promise<Sheet[]> {
  try {
    return await readJson<Sheet[]>(path.join("sheets", `${slug}.json`));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

/** Кейс-лонгрид проекта (`content/cases/<slug>.json`), если он есть. */
async function readCase(slug: string): Promise<ProjectCase | undefined> {
  try {
    return await readJson<ProjectCase>(path.join("cases", `${slug}.json`));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

export async function getProjects(): Promise<Project[]> {
  const records = await readJson<ProjectRecord[]>("projects.json");
  return Promise.all(
    records.map(async (p) => {
      const [sheets, cs] = await Promise.all([readSheets(p.slug), readCase(p.slug)]);
      return cs ? { ...p, sheets, case: cs } : { ...p, sheets };
    }),
  );
}

export async function getProject(slug: string): Promise<Project | null> {
  const projects = await getProjects();
  return projects.find((p) => p.slug === slug) ?? null;
}

/**
 * Соседние проекты для навигации «предыдущий / следующий» на странице проекта (по кругу).
 * Круг — среди проектов с тем же `hidden`: скрытые с главной не попадают соседями к видимым.
 */
export async function getProjectNeighbours(slug: string): Promise<{
  prev: Project | null;
  next: Project | null;
}> {
  const all = await getProjects();
  const self = all.find((p) => p.slug === slug);
  const projects = all.filter((p) => !!p.hidden === !!self?.hidden);
  const i = projects.findIndex((p) => p.slug === slug);
  if (i === -1) return { prev: null, next: null };
  if (projects.length < 2) return { prev: null, next: null };
  const n = projects.length;
  return { prev: projects[(i - 1 + n) % n], next: projects[(i + 1) % n] };
}
