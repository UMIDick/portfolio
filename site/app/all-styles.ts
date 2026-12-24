/**
 * Стили всех страниц — одним файлом, который приходит с первой страницей (подключён в layout.tsx).
 * Next режет стили по страницам и дочитывает остальное по ходу дела, а каждый новый файл стилей заставляет
 * браузер заново посчитать вид всех элементов страницы (~900 штук, 100–250 мс на ноутбуке): это попадало
 * в прокрутку «резюме → проекты» и в сам переход на страницу проекта. Лишнего в первом файле — ~3 КБ.
 * Новый компонент со своими стилями — добавить строку сюда. Порядок — как шёл на страницах: сначала
 * компоненты, стили самой страницы последними.
 */
import "@/components/Intro.module.css";
import "@/components/ToolCards.module.css";
import "@/components/Cta.module.css";
import "@/components/Resume.module.css";
import "@/components/ProjectCards.module.css";
import "@/components/Contacts.module.css";
import "@/components/SheetViewer.module.css";
import "@/components/RenderStrip.module.css";
import "@/components/WalkCover.module.css";
import "@/components/ProjectModel.module.css";
import "@/components/SheetGallery.module.css";
import "@/app/projects/[slug]/page.module.css";
