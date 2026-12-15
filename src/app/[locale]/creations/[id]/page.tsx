import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MoveRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { setPageLocale } from "@/i18n/page-locale";
import { brandCopy } from "@/content/brand";
import { caseFor } from "@/content/case-studies";
import { displayWorkCases, findDisplayWork, findNextWork } from "@/content/work-copy";
import { ContactCallout, Tags, WorkGraphic } from "@/components/PortfolioUI";

type Props = { params: Promise<{ locale: Locale; id: string }> };

export function generateStaticParams() {
  return displayWorkCases.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const work = findDisplayWork(id);
  if (!work) notFound();
  return { title: work.title[locale], description: caseFor(id).result[locale] };
}

export default async function CreationDetail({ params }: Props) {
  const { id } = await params;
  const locale = await setPageLocale(params);
  const work = findDisplayWork(id);
  if (!work) notFound();
  const ja = locale === "ja";
  const study = caseFor(id);
  const next = findNextWork(id);
  return (
    <>
      <article className="page-width inner-page case-page">
        <Link className="text-link back" href={`/${locale}/creations`}>
          <ArrowLeft aria-hidden="true" />{ja ? "開発事例一覧へ" : "All case studies"}
        </Link>
        <header className="detail-hero">
          <div>
            <p className="field">{study.field[locale]}</p>
            <h1>{work.title[locale]}</h1>
            <p className="lead">{study.challenge[locale]}</p>
          </div>
          <WorkGraphic id={id} detail />
        </header>
        <p className="note">{brandCopy[locale].note}</p>
        <div className="case-body">
          <div>
            <section>
              <h2>{ja ? "担当した範囲" : "Our contribution"}</h2>
              <p>{study.responsibility[locale]}</p>
            </section>
            <section>
              <h2>{ja ? "実装したこと" : "What changed"}</h2>
              <p>{study.result[locale]}</p>
            </section>
          </div>
          <aside>
            <dl>
              <dt>{ja ? "制作区分" : "Engagement"}</dt>
              <dd>{work.kind[locale]}</dd>
              <dt>{ja ? "期間" : "Period"}</dt>
              <dd>{work.period[locale]}</dd>
              <dt>{ja ? "使用技術" : "Technologies"}</dt>
              <dd><Tags items={work.technologies} /></dd>
            </dl>
          </aside>
        </div>
        <details className="disclosure">
          <summary>{ja ? "実装の詳細" : "Implementation details"}</summary>
          {work.copy.sections.map((section) => (
            <div key={section.title.en}>
              <h3>{section.title[locale]}</h3>
              <p>{locale === "ja" ? section.body.ja : section.body.en.replace(/^I /, "We ").replace(/^My /, "Our ")}</p>
            </div>
          ))}
        </details>
        <Link className="next-case" href={`/${locale}/creations/${next.id}`}>
          <span>{ja ? "次の事例" : "Next case"}</span>
          <strong>{next.title[locale]}</strong><MoveRight aria-hidden="true" />
        </Link>
      </article>
      <ContactCallout locale={locale} />
    </>
  );
}
