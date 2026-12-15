import { MoveRight } from "lucide-react";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { copy } from "@/content/studio-pages";
import { Arch, ContactLink, EndMark, LineLink } from "@/components/Editorial";

export async function generateMetadata({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  return { title: locale === "ja" ? "できること" : "Services", description: copy[locale].svcIntro };
}

export default async function Services({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  const c = copy[locale];
  return (
    <>
      <article className="page-width inner-page services-page">
        <header className="service-intro">
          <div>
            <p className="kicker">{ja ? "できること" : "Services"}</p>
            <h1>
              {ja ? (
                <>
                  どの作業を、
                  <br />
                  <EndMark>変えたいですか。</EndMark>
                </>
              ) : (
                c.svcTitle
              )}
            </h1>
            <div className="task-links">
              {c.services.map(({ task, slug }) => (
                <a key={slug} href={"#" + slug}>
                  {task}
                  <MoveRight aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
          <Arch />
        </header>
        <p className="service-introduction">{c.svcIntro}</p>
        {c.services.map(({ service, body, slug, work, link }, i) => (
          <section id={slug} key={slug} className="service-detail" tabIndex={-1}>
            <div>
              <span aria-hidden="true">0{i + 1}</span>
              <h2>{service}</h2>
            </div>
            <div>
              <p>{body}</p>
              <LineLink href={`/${locale}/creations/${work}`}>{link}</LineLink>
            </div>
          </section>
        ))}
        <LineLink href={`/${locale}/about`}>{c.guideLink}</LineLink>
      </article>
      <ContactLink locale={locale} />
    </>
  );
}
