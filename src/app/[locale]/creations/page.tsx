import type { Metadata } from "next";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { displayWorkCases } from "@/content/work-copy";
import { brandCopy } from "@/content/brand";
import { PageIntro, ContactCallout } from "@/components/PortfolioUI";
import WorkExplorer from "@/components/WorkExplorer";

const copy = {
  ja: {
    title: "開発事例",
    body: "業務システムの改修から無償の依頼制作まで。課題と担当範囲、実際に実装した機能を紹介します。",
  },
  en: {
    title: "Development work",
    body: "From business system updates to a pro bono commission, explore the need, our contribution and the features implemented.",
  },
};

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const locale = await setPageLocale(params);
  return { title: copy[locale].title, description: copy[locale].body };
}

export default async function Creations({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const entries = displayWorkCases.map(({ id, title, category }) => ({ id, title, category }));
  return (
    <>
      <div className="page-width inner-page">
        <PageIntro eyebrow="Abocado / Work" {...copy[locale]} />
        <WorkExplorer locale={locale} entries={entries} />
        <p className="note">{brandCopy[locale].note}</p>
      </div>
      <ContactCallout locale={locale} />
    </>
  );
}
