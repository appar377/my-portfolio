import Link from "next/link";
import { MoveRight } from "lucide-react";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { brandCopy } from "@/content/brand";
import { displayWorkCases } from "@/content/work-copy";
import { services } from "@/content/studio";
import { ContactCallout, WorkCard } from "@/components/PortfolioUI";
import Products from "@/components/Products";
import StudioSculpture from "@/components/StudioSculpture";
import WorkProcess from "@/components/WorkProcess";

const featured = new Set(["business-web-mobile", "workflow-automation", "investment-information"]);
const selected = displayWorkCases.filter((work) => featured.has(work.id));
const additional = displayWorkCases.filter((work) => !featured.has(work.id));

export default async function Home({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  const c = brandCopy[locale];

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="page-width hero-layout">
          <div className="hero-copy">
            <p className="kicker">Abocado · Development Studio</p>
            <h1 id="hero-title">{c.headline[0]}<br /><em>{c.headline[1]}</em></h1>
            <p className="hero-description">{c.body}</p>
            <div className="actions">
              <Link className="button" href={`/${locale}/contact`}>{c.contact}<MoveRight aria-hidden="true" /></Link>
              <Link className="text-link" href="#work">{c.work}</Link>
            </div>
            <small className="brief-notice">{c.status}</small>
          </div>
          <StudioSculpture locale={locale} />
        </div>
      </section>
      <nav className="capabilities page-width" aria-label={ja ? "依頼できる開発" : "Development services"}>
        {services.map((service) => (
          <Link key={service.id} href={`/${locale}/services#service-${service.id}`}>
            <span>{service.title[locale]}</span><MoveRight aria-hidden="true" />
          </Link>
        ))}
      </nav>
      <section className="page-width section work" id="work" aria-labelledby="work-title">
        <div className="section-heading">
          <div>
            <p className="kicker">Client work</p>
            <h2 id="work-title">{c.works}</h2>
          </div>
          <Link className="text-link" href={`/${locale}/creations`}>{c.allWork}</Link>
        </div>
        <div className="work-grid">
          {selected.map((entry) => <WorkCard key={entry.id} locale={locale} work={entry} />)}
        </div>
        <p className="note">{c.note}</p>
        <div className="additional-work">
          <h3>{ja ? "そのほかの開発経験" : "Other project experience"}</h3>
          {additional.map((entry) => (
            <Link key={entry.id} href={`/${locale}/creations/${entry.id}`}>
              {entry.title[locale]}
            </Link>
          ))}
        </div>
      </section>
      <Products locale={locale} />
      <WorkProcess locale={locale} />
      <ContactCallout locale={locale} />
    </>
  );
}
