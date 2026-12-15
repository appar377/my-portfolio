import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { copy } from "@/content/studio-pages";
import Worksheet from "@/components/Worksheet";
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
      <section className="page-width brief" id="worksheet">
        <div>
          <h2>{c.sheetName}</h2>
          <p>{c.sheetLead}</p>
          <p className="small">{c.privacy}</p>
        </div>
        <div>
          <ol>
            {c.prompts.map((line, i) => (
              <li key={line}>
                <span aria-hidden="true">0{i + 1}</span>
                {line}
              </li>
            ))}
          </ol>
          <p className="small">{c.example}</p>
        </div>
      </section>
      <div className="page-width page-outro">
        <LineLink href={`/${locale}/services`}>{c.svcLink}</LineLink>
      </div>
    </div>
  );
}
