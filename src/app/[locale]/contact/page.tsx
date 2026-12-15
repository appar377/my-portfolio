import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { copy } from "@/content/studio-pages";
import Worksheet, { ProjectBrief } from "@/components/Worksheet";
import { LineLink } from "@/components/Editorial";

export async function generateMetadata({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  return { title: locale === "ja" ? "お問い合わせ" : "Contact", description: copy[locale].notice };
}

export default async function Contact({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const c = copy[locale];
  return (
    <div className="inner-page contact-page">
      <Worksheet locale={locale} />
      <ProjectBrief locale={locale} />
      <div className="page-width page-outro">
        <LineLink href={`/${locale}/services`}>{c.svcLink}</LineLink>
      </div>
    </div>
  );
}
