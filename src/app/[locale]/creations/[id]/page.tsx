import Link from "next/link";
import { notFound } from "next/navigation";
import { MoveLeft, MoveRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { setPageLocale } from "@/i18n/page-locale";
import { caseFor } from "@/content/case-studies";
import { entries, findEntry } from "@/content/work-index";
import { findDisplayWork } from "@/content/work-copy";
import { copy } from "@/content/studio-pages";
import { ContactLink, EndMark, WorkImage } from "@/components/Editorial";

type Props = { params: Promise<{ locale: Locale; id: string }> };

export function generateStaticParams() {
  return entries.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: Props) {
  const { locale, id } = await params;
  const work = findEntry(id);
  if (!work) notFound();
  return { title: work[locale].name, description: work[locale].summary };
}

export default async function Detail({ params }: Props) {
  const { id } = await params;
  const locale = await setPageLocale(params);
  const work = findEntry(id);
  const detail = findDisplayWork(id);
  if (!work || !detail) notFound();
  const study = caseFor(id);
  const next = entries[(entries.indexOf(work) + 1) % entries.length];
  const ja = locale === "ja";
  const c = copy[locale];
  const sections = [study.challenge, study.responsibility, study.result];

  return (
    <>
      <article className="page-width inner-page case-page">
        <Link className="back-link" href={`/${locale}/creations`}>
          <MoveLeft aria-hidden="true" />
          {ja ? "開発事例一覧" : "All work"}
        </Link>
        <header className="case-intro">
          <div>
            <p className="kicker">{work[locale].name}</p>
            <h1>
              {ja && work.image === "car" ? (
                <>
                  在庫を探せる<span className="case-line">管理画面。</span>写真を送り直せる
                  <span className="case-line">
                    <EndMark>アプリ。</EndMark>
                  </span>
                </>
              ) : (
                <EndMark>{work[locale].headline}</EndMark>
              )}
            </h1>
          </div>
          <div className="case-photo">
            <WorkImage work={work} priority />
          </div>
        </header>
        <div className="case-sections">
          {sections.map((text, i) => (
            <section key={c.caseParts[i]}>
              <h2>{c.caseParts[i]}</h2>
              <p>{text[locale]}</p>
            </section>
          ))}
        </div>
        <details className="implementation">
          <summary>{ja ? "実装の詳細" : "Implementation details"}</summary>
          {detail.sections.map(({ title, body }) => (
            <section key={title.en}>
              <h3>{title[locale]}</h3>
              <p>{body[locale]}</p>
            </section>
          ))}
          <p className="stack" lang="en">
            {detail.technologies.join("  ·  ")}
          </p>
          {!/確認中|to be confirmed/.test(detail.period[locale]) && <p>{detail.period[locale]}</p>}
        </details>
        <p className="small">{c.note}</p>
        <Link href={`/${locale}/creations/${next.id}`} className="next-work">
          <span>{ja ? "次の事例" : "Next project"}</span>
          <strong>{next[locale].name}</strong>
          <MoveRight aria-hidden="true" />
        </Link>
      </article>
      <ContactLink locale={locale} />
    </>
  );
}
