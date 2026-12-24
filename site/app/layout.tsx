import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import ScreenPager from "@/components/ScreenPager";
import ViewTransitionScroll from "@/components/ViewTransitionScroll";
import { getSite } from "@/lib/content";
import "./globals.css";
import "./all-styles";

/**
 * GOST Type A: WOFF2 (16 КБ, контуры те же, что в public/fonts/GOST_A.ttf) и загрузка вместе со стилями —
 * раньше шрифт приходил после первой раскладки, и браузер раскладывал все надписи дважды.
 * Когда заказчик пришлёт жирное начертание — добавить второй файл в src с weight: "700".
 */
const gost = localFont({
  src: "./fonts/GOST_A.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-gost",
  adjustFontFallback: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    // Публичный адрес сайта — задать в .env как SITE_URL, когда появится домен
    metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
    title: {
      default: site.title,
      template: `%s — ${site.resume.name}`,
    },
    description: site.description,
    openGraph: {
      title: site.title,
      description: site.description,
      locale: "ru_RU",
      type: "website",
    },
  };
}

/* colorScheme здесь не ставим: тёмная схема задана в globals.css (color-scheme у :root), а метку Next при
   каждом переходе снимал и ставил снова — браузер считал это сменой темы и пересчитывал всю страницу */
export const viewport: Viewport = {
  themeColor: "#161826",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={gost.variable}>
      <body>
        {children}
        <ScreenPager />
        <ViewTransitionScroll />
        {/* Перехват кнопки «Назад» раньше роутера Next: слушатель должен быть
            зарегистрирован первым (см. ProjectModel — обратная анимация макета) */}
        <Script id="popstate-hook" strategy="beforeInteractive">
          {`addEventListener("popstate",function(e){var h=window.__popstateHook;if(h)h(e)},true)`}
        </Script>
      </body>
    </html>
  );
}
