import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { copy } from "@/content/studio-pages";
import WorkExplorer from "@/components/WorkExplorer";
import { LineLink } from "@/components/Editorial";

export async function generateMetadata({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  return { title: copy[locale].indexHead, description: copy[locale].intro };
}

export default async function Creations({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const c = copy[locale];
  return (
    <div className="inner-page page-width work-page">
      <h1>{c.indexHead}</h1>
      <WorkExplorer locale={locale} labels={c.filters} summaries={c.featured} />
      <div className="work-foot">
        <p className="small">{c.note}</p>
        <LineLink href={`/${locale}/services`}>{c.svcLink}</LineLink>
      </div>
    </div>
  );
}
