import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { copy } from "@/content/studio-pages";
import { EndMark, LineLink, Stages } from "@/components/Editorial";

export async function generateMetadata({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  return {
    title: locale === "ja" ? "ご依頼ガイド" : "Project guide",
    description: copy[locale].guideIntro,
  };
}

export default async function Guide({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  const c = copy[locale];
  return (
    <article className="page-width inner-page guide-page">
      <header>
        <p className="kicker">{ja ? "ご依頼ガイド" : "Project guide"}</p>
        <h1>
          {ja ? (
            <>
              動く画面で、
              <br />
              <EndMark>一緒に確かめます。</EndMark>
            </>
          ) : (
            <>
              Review working
              <br />
              <EndMark>software together.</EndMark>
            </>
          )}
        </h1>
        <p className="guide-intro">{c.guideIntro}</p>
      </header>
      <Stages locale={locale} expanded />
      <LineLink href={`/${locale}/contact`}>{c.contactLink}</LineLink>
      <section className="quality">
        <h2>{c.quality[0]}</h2>
        <p>{c.quality[1]}</p>
      </section>
    </article>
  );
}
