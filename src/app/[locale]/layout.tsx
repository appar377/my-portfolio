import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import BrandMark from "@/components/BrandMark";
import SettingLang from "@/components/SettingLang";
import StudioMotion from "@/components/StudioMotion";
import MotionSetting from "@/components/MotionSetting";
import { routing } from "@/i18n/routing";
import { setPageLocale } from "@/i18n/page-locale";
import { navigationItems } from "@/content/navigation";
import { copy } from "@/content/studio-pages";
import "@/app/studio-site.css";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const locale = await setPageLocale(params);
  const title =
    locale === "ja"
      ? "業務システムの改修・Web・アプリ開発"
      : "Business software, web and mobile development";
  return {
    title: { default: "Abocado | " + title, template: "%s | Abocado" },
    description: copy[locale].lead,
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  return (
    <html lang={locale}>
      <body>
        <noscript>
          <style>{`
            html { scroll-behavior: auto; }
            .site-header { position: absolute; }
            .motion-setting, .menu-toggle, .filters, .template-actions button { display: none; }
            .prologue { height: var(--stage); }
            .film { position: relative; }
            .film::after { opacity: 1; background: linear-gradient(transparent 88%, #092144); }
          `}</style>
        </noscript>
        <a className="skip-link" href="#main-content">
          {ja ? "本文へ移動" : "Skip to content"}
        </a>
        <Header locale={locale} />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <footer className="site-footer">
          <div className="page-width footer-layout">
            <Link
              className="footer-brand"
              href={`/${locale}`}
              aria-label={ja ? "Abocado ホーム" : "Abocado home"}
            >
              <BrandMark />
            </Link>
            <nav
              id="footer-nav"
              className="footer-links"
              aria-label={ja ? "フッターナビゲーション" : "Footer navigation"}
            >
              {navigationItems.map(({ path, label }) => (
                <Link key={path} href={`/${locale}/${path}`}>
                  {label[locale]}
                </Link>
              ))}
            </nav>
            <SettingLang locale={locale} />
            <div className="footer-meta">
              <small>© Abocado</small>
              <MotionSetting locale={locale} />
              <a
                href="https://github.com/appar377/my-portfolio"
                target="_blank"
                rel="noopener noreferrer"
                lang="en"
              >
                GitHub ↗
              </a>
            </div>
          </div>
        </footer>
        <StudioMotion />
      </body>
    </html>
  );
}
