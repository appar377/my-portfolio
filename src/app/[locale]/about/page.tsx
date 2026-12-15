import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { brandCopy } from "@/content/brand";
import { careerItems } from "@/content/career";
import { PageIntro, ContactCallout } from "@/components/PortfolioUI";
import WorkProcess from "@/components/WorkProcess";

const intro = {
  ja: "Abocadoは広島を拠点に、業務システムやアプリをつくる開発スタジオです。受託開発と並行して、コーヒーや料理、日々の体験をテーマに自社プロダクトを育てています。",
  en: "Abocado is a software studio in Hiroshima, Japan. Alongside client projects, we develop our own products around coffee, cooking and everyday experiences.",
};

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const locale = await setPageLocale(params);
  return { title: brandCopy[locale].about, description: intro[locale] };
}

export default async function About({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  return (
    <>
      <div className="page-width">
        <PageIntro eyebrow="Abocado / Studio" title={brandCopy[locale].about} body={intro[locale]} />
        <div className="studio-photo" data-parallax="">
          <Image src="/images/atelier/workspace.webp" alt="" fill priority sizes="100vw" unoptimized />
        </div>
        <p className="note">{ja ? "写真はイメージです。" : "Illustrative photograph."}</p>
      </div>
      <WorkProcess locale={locale} />
      <section className="page-width inner-page owner">
        <h2>{ja ? "開発担当" : "Meet the developer"}</h2>
        <p>{ja ? "上垣内 裕介。製造・品質管理を経験し、Webサービスや業務システム、モバイルアプリの開発に携わってきました。" : "Yusuke’s background spans manufacturing and quality control, web services, business systems and mobile apps."}</p>
        <details className="disclosure">
          <summary>{ja ? "これまでの経歴" : "Career history"}</summary>
          <ol className="career-list">
            {careerItems.map((item) => (
              <li key={item.id}>
                <small>{item.period[locale]}</small>
                <div>
                  <h3>{item.title[locale]}</h3>
                  <p>{item.body[locale]}</p>
                  {item.workId && (
                    <Link className="text-link" href={`/${locale}/creations/${item.workId}`}>
                      {ja ? "関連する開発事例" : "Related case study"}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </details>
        <Link className="text-link" href={`/${locale}/blog`}>{ja ? "技術記事を読む" : "Technical articles"}</Link>
      </section>
      <ContactCallout locale={locale} />
    </>
  );
}
