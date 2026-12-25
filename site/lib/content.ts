import "server-only";
import { promises as fs } from "node:fs";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { asset } from "./asset";
import type { Project, Sheet, Site, Walk } from "./types";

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

type ProjectRecord = Omit<Project, "sheets" | "renders" | "model" | "walk"> & { walk?: Omit<Walk, "href" | "warm"> };

/** Копии 3D-прогулок: адрес с версией и файлы, которые можно скачать до входа. Пишет scripts/copy-walk.mjs. */
const WALKS = path.join(process.cwd(), "public/c/walk.json");
const walks: Record<string, Pick<Walk, "href" | "warm">> = existsSync(WALKS) ? JSON.parse(readFileSync(WALKS, "utf8")) : {};

async function readSheets(slug: string, dir = "sheets"): Promise<Sheet[]> {
  try {
    return (await readJson<Sheet[]>(path.join(dir, `${slug}.json`))).map((s) => ({ ...s, src: asset(s.src) }));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

export async function getProjects(): Promise<Project[]> {
  const records = (await readJson<ProjectRecord[]>("projects.json")).filter((p) => !p.hidden);
  return Promise.all(
    records.map(async (p) => ({
      ...withAssets(p),
      sheets: await readSheets(p.slug),
      renders: await readSheets(p.slug, "renders"),
    })),
  );
}

/** Адреса файлов проекта — с версией (lib/asset.ts), и набор файлов 3D-макета. */
function withAssets(p: ProjectRecord) {
  const icon = { dark: asset(p.icon.dark), light: asset(p.icon.light) };
  const file = (name: string) => asset(`/projects/${p.slug}/${name}`);
  return {
    ...p,
    icon,
    cover: p.cover && { ...p.cover, src: asset(p.cover.src) },
    // Копии прогулки нет (node scripts/copy-walk.mjs не запускали) — на её месте обычный планшет
    walk: p.walk && walks[p.slug] && { ...p.walk, ...walks[p.slug], cover: asset(p.walk.cover) },
    model: {
      slug: p.slug,
      icon: icon.dark,
      ink: p.palette.ink,
      bg: p.palette.bg,
      files: { data: file("model.json"), packed: file("model.glbz"), glb: file("model.glb"), plate: file("plate.webp") },
    },
  };
}

export async function getProject(slug: string): Promise<Project | null> {
  const projects = await getProjects();
  return projects.find((p) => p.slug === slug) ?? null;
}

/** Соседние проекты для навигации «предыдущий / следующий» на странице проекта (по кругу). */
export async function getProjectNeighbours(slug: string): Promise<{
  prev: Project | null;
  next: Project | null;
}> {
  const projects = await getProjects();
  const i = projects.findIndex((p) => p.slug === slug);
  if (i === -1) return { prev: null, next: null };
  if (projects.length < 2) return { prev: null, next: null };
  const n = projects.length;
  return { prev: projects[(i - 1 + n) % n], next: projects[(i + 1) % n] };
}
