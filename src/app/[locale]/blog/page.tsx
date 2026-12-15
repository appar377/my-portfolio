import type { Metadata } from "next";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { technicalNotesUrl } from "@/content/site";
import { ContactCallout, PageIntro } from "@/components/PortfolioUI";

const copy = {
  ja: { title: "技術記事", body: "開発中に調べたことや実装の工夫を、TechNoteに日本語でまとめています。" },
  en: { title: "Technical articles", body: "Abocado publishes research notes and implementation techniques on TechNote in Japanese." },
};

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const locale = await setPageLocale(params);
  return { title: copy[locale].title, description: copy[locale].body };
}

export default async function Blog({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  return (
    <>
      <div className="page-width inner-page">
        <PageIntro eyebrow="Abocado / Journal" {...copy[locale]} />
        <div className="actions">
          <a className="button" href={technicalNotesUrl} target="_blank" rel="noopener noreferrer">
            {locale === "ja" ? "TechNoteを読む" : "Visit TechNote"}
          </a>
          <a className="text-link" href="https://github.com/appar377/tech-note" target="_blank" rel="noopener noreferrer">
            {locale === "ja" ? "GitHubでソースを見る" : "View source on GitHub"}
          </a>
        </div>
      </div>
      <ContactCallout locale={locale} />
    </>
  );
}
