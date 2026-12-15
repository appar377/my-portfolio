import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import BrandMark from "@/components/BrandMark";
import SettingLang from "@/components/SettingLang";
import StudioMotion from "@/components/StudioMotion";
import { routing } from "@/i18n/routing";
import { setPageLocale } from "@/i18n/page-locale";
import { technicalNotesUrl } from "@/content/site";
import { navigationItems } from "@/content/navigation";
import { brandCopy } from "@/content/brand";
import "@/app/studio-site.css";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const locale = await setPageLocale(params);
  const copy = brandCopy[locale];
  return {
    title: { default: "Abocado | " + copy.title, template: "%s | Abocado" },
    description: copy.body,
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  return (
    <html lang={locale}>
      <body>
        <a className="skip-link" href="#main-content">{ja ? "本文へ移動" : "Skip to content"}</a>
        <Header locale={locale} />
        <main id="main-content" tabIndex={-1}>{children}</main>
        <footer className="site-footer">
          <div className="page-width footer-layout">
            <div>
              <Link className="footer-brand" href={`/${locale}`} aria-label={ja ? "Abocado ホーム" : "Abocado home"}>
                <BrandMark />
              </Link>
              <p>{brandCopy[locale].tagline}</p>
            </div>
            <nav className="footer-links" aria-label={ja ? "フッターナビゲーション" : "Footer navigation"}>
              {navigationItems.map(({ path, label }) => (
                <Link key={path} href={`/${locale}/${path}`}>{label[locale]}</Link>
              ))}
              <Link href={`/${locale}/blog`}>{ja ? "技術記事" : "Articles"}</Link>
            </nav>
            <div className="footer-meta">
              <small>© Abocado</small>
              <a href={technicalNotesUrl} target="_blank" rel="noopener noreferrer">Orifolio</a>
              <a href="https://github.com/appar377/my-portfolio" target="_blank" rel="noopener noreferrer">GitHub</a>
              <SettingLang locale={locale} />
            </div>
          </div>
        </footer>
        <StudioMotion locale={locale} />
      </body>
    </html>
  );
}
