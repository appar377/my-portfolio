import type { Metadata } from "next";
import Link from "next/link";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { brandCopy } from "@/content/brand";
import { services } from "@/content/studio";
import { displayWorkCases } from "@/content/work-copy";
import WorkProcess from "@/components/WorkProcess";
import { ContactCallout, PageIntro } from "@/components/PortfolioUI";

const intro = {
  ja: "既存サービスの一部分から、新しいアプリの設計・開発まで。今の業務とご希望に合わせて、担当する範囲を決めます。",
  en: "From one change in an existing service to designing and building a new app, we agree on scope around your workflow and priorities.",
};

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const locale = await setPageLocale(params);
  return { title: brandCopy[locale].services, description: intro[locale] };
}

export default async function Services({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  return (
    <>
      <div className="page-width">
        <PageIntro eyebrow="Abocado / Services" title={brandCopy[locale].services} body={intro[locale]} />
        <div className="service-list">
          {services.map((item) => {
            const work = displayWorkCases.find((entry) => entry.id === item.work);
            return (
              <article id={`service-${item.id}`} key={item.id}>
                <div>
                  <p className="field">{item.title[locale]}</p>
                  <h2>{item.need[locale]}</h2>
                </div>
                <div>
                  <p>{item.body[locale]}</p>
                  {work && (
                    <Link className="text-link" href={`/${locale}/creations/${work.id}`}>
                      {locale === "ja" ? "関連事例" : "Related work"} · {work.title[locale]}
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <WorkProcess locale={locale} />
      <ContactCallout locale={locale} />
    </>
  );
}
