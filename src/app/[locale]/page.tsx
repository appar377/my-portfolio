import Link from "next/link";
import { MoveRight } from "lucide-react";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { copy } from "@/content/studio-pages";
import { Arch, EndMark, LineLink, Stages } from "@/components/Editorial";
import LightFilm from "@/components/LightFilm";
import WorkExplorer from "@/components/WorkExplorer";
import Worksheet, { ProjectBrief } from "@/components/Worksheet";
import type { ReactNode } from "react";

function Chapter({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={`chapter chapter-${name}`} id={name} tabIndex={-1}>
      {name === "work" && <span className="landing" id="selected" tabIndex={-1} />}
      <div className="chapter-track">
        <div className="chapter-lock">
          <div className="chapter-face">{children}</div>
        </div>
      </div>
    </div>
  );
}

export default async function Home({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const c = copy[locale];
  const ja = locale === "ja";
  return (
    <div className="story">
      <LightFilm locale={locale}>
        <div className="film-title">
          <p lang="en" className="studio-name">
            Software Development Studio
          </p>
          <h1>
            {c.title.map((line) => (
              <span key={line}>
                <EndMark>{line}</EndMark>
              </span>
            ))}
          </h1>
          <p className="film-deck">
            {ja ? (
              <>
                Abocadoは、業務システムの改修、
                <br className="narrow-break" />
                Web・スマホアプリの開発、
                <br className="wide-break" />
                日々の作業の
                <br className="narrow-break" />
                自動化を手がける開発スタジオです。
              </>
            ) : (
              c.lead
            )}
          </p>
          <LineLink href={`/${locale}/creations`}>{c.workLink}</LineLink>
        </div>
      </LightFilm>
      <div className="daylight">
        <Chapter name="work">
          <div className="bridge" aria-hidden="true" />
          <section className="page-width home-work">
            <h2>{c.homeWork}</h2>
            <WorkExplorer home locale={locale} labels={c.filters} />
            <LineLink href={`/${locale}/creations`}>{c.allLink}</LineLink>
          </section>
        </Chapter>
        <Chapter name="services">
          <section className="page-width home-services">
            <Arch />
            <div>
              <Link className="kicker" href={`/${locale}/services`}>
                {ja ? "できること" : "Services"}
              </Link>
              <h2>
                {ja ? (
                  <>
                    どの作業を、
                    <br />
                    <EndMark>変えたいですか。</EndMark>
                  </>
                ) : (
                  <EndMark>{c.svcTitle}</EndMark>
                )}
              </h2>
              <div className="task-links">
                {c.services.map(({ short, slug }) => (
                  <Link key={slug} href={`/${locale}/services#${slug}`}>
                    {short}
                    <MoveRight aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </Chapter>
        <Chapter name="guide">
          <section className="page-width home-guide">
            <p className="kicker">{ja ? "ご依頼ガイド" : "Project guide"}</p>
            <h2>
              {ja ? (
                <>
                  動く画面で、
                  <br className="narrow-break" />
                  <EndMark>一緒に確かめます。</EndMark>
                </>
              ) : (
                <EndMark>{c.guideHead}</EndMark>
              )}
            </h2>
            <Stages locale={locale} />
            <LineLink href={`/${locale}/about`}>{c.guideLink}</LineLink>
          </section>
        </Chapter>
        <Chapter name="contact">
          <Worksheet home locale={locale} />
          <ProjectBrief locale={locale} />
        </Chapter>
      </div>
    </div>
  );
}
